import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { directOpenAI } from "@zoonk/ai/direct-providers";
import { OPENAI_BREAKPOINT, OPENAI_EXPLICIT_MODE } from "@zoonk/ai/prompt-cache";
import { logError, logInfo } from "@zoonk/utils/logger";
import {
  Output,
  generateText,
  experimental_getBatchResults as getBatchResults,
  experimental_getBatchStatus as getBatchStatus,
  experimental_startBatch as startBatch,
} from "ai";
import z from "zod";
import { hashJson } from "./comparisons/identity";
import { readOptional, writeRecord } from "./comparisons/storage";
import { recordCalls } from "./spend-meter";
import { type JudgeRun, type TokenUsage, toTokenUsage } from "./types";

/**
 * Rejudging 64 blind-read outputs (18 Nov 2026), GPT-6.2 Astra matched 9 of 32 blind verdicts to
 * GPT-6 Astra's 5 and picked the opposite winner as often (11 to 10), at about $0.09 a judgment
 * against $0.13 and half the wait. It scores about 0.19 lower, so compare a task's models only on
 * results from the same judge (each saved result records `judge.modelId`); rows saved before then
 * are GPT-6 Astra's.
 */
export const SCORING_JUDGE_MODEL_ID = "openai/gpt-6.2-astra";

/**
 * `off` scores nothing, `batch` sends judgments through OpenAI's Batch API at half the price and
 * waits for them, `live` calls the judge at once at the full price.
 */
export type JudgeMode = "off" | "batch" | "live";

/** The judgment isn't available in this pass: judging is off, or it's waiting in a batch. */
export class JudgmentPendingError extends Error {
  override name = "JudgmentPendingError";
}

type JudgeRequest = { instructions: string; prompt: string; schema: z.ZodType };
type Answer = { text: string; usage: TokenUsage };

const BATCH_POLL_MS = 30_000;

const tokenUsageSchema = z.object({
  cacheReadTokens: z.number().optional(),
  cacheWriteTokens: z.number().optional(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  reasoningTokens: z.number().optional(),
});

const batchStoreSchema = z.object({
  answers: z.record(z.string(), z.object({ text: z.string(), usage: tokenUsageSchema })),
  batches: z.array(
    z.object({
      batch: z.object({ id: z.string(), provider: z.string(), version: z.literal(2) }),
      keys: z.array(z.string()),
    }),
  ),
});

type BatchStore = z.infer<typeof batchStoreSchema>;

let mode: JudgeMode = "off";
let answers = new Map<string, Answer>();
const pending = new Map<string, JudgeRequest>();

export function setJudgeMode(next: JudgeMode): void {
  mode = next;
}

/** A batch outlives the process that started it, so a rerun collects it instead of paying again. */
function batchStoreFile(taskId: string): string {
  return path.join(process.cwd(), ".judge-batches", `${taskId}.json`);
}

async function loadBatchStore(taskId: string): Promise<BatchStore> {
  return (
    (await readOptional(batchStoreFile(taskId), batchStoreSchema)) ?? { answers: {}, batches: [] }
  );
}

async function saveBatchStore(taskId: string, store: BatchStore): Promise<void> {
  await writeRecord(batchStoreFile(taskId), batchStoreSchema, store, true);
}

export async function loadBatchAnswers(taskId: string): Promise<void> {
  const store = await loadBatchStore(taskId);
  answers = new Map(Object.entries(store.answers));
  pending.clear();
}

function requestKey({ instructions, prompt, schema }: JudgeRequest): string {
  return hashJson({
    instructions,
    model: SCORING_JUDGE_MODEL_ID,
    prompt,
    schema: z.toJSONSchema(schema),
  });
}

function batchAnswer<T>(key: string, schema: z.ZodType<T>): { judge: JudgeRun; output: T } | null {
  const answer = answers.get(key);

  if (!answer) {
    return null;
  }

  try {
    const output = schema.parse(JSON.parse(answer.text));

    return {
      judge: { modelId: SCORING_JUDGE_MODEL_ID, serviceTier: "batch", usage: answer.usage },
      output,
    };
  } catch (error) {
    answers.delete(key);
    throw error;
  }
}

export async function judge<T>(request: {
  instructions: string;
  prompt: string;
  schema: z.ZodType<T>;
}): Promise<{ judge: JudgeRun; output: T }> {
  const { instructions, prompt, schema } = request;

  if (mode === "live") {
    const { output, usage } = await generateText({
      instructions,
      model: SCORING_JUDGE_MODEL_ID,
      output: Output.object({ schema }),
      prompt,
    });

    return { judge: { modelId: SCORING_JUDGE_MODEL_ID, usage: toTokenUsage(usage) }, output };
  }

  if (mode === "off") {
    throw new JudgmentPendingError("Judging is off: pass --score to judge.");
  }

  const key = requestKey(request);
  const answered = batchAnswer(key, schema);

  if (answered) {
    return answered;
  }

  pending.set(key, request);
  throw new JudgmentPendingError("Waiting for the judge's batch.");
}

/** The Batch API sends one response format with every request, so each schema gets its own batch. */
function groupBySchema(requests: [string, JudgeRequest][]) {
  return [
    ...Map.groupBy(requests, ([, request]) => hashJson(z.toJSONSchema(request.schema))).values(),
  ];
}

async function startJudgeBatch(group: [string, JudgeRequest][]) {
  const schema = group[0]?.[1].schema ?? z.never();

  const batch = await startBatch({
    output: Output.object({ schema }),
    provider: directOpenAI,
    requests: group.map(([key, { instructions, prompt }]) => ({
      id: key,
      instructions: { content: instructions, providerOptions: OPENAI_BREAKPOINT, role: "system" },
      model: SCORING_JUDGE_MODEL_ID.replace(/^openai\//u, ""),
      prompt,
      providerOptions: { openai: { promptCacheOptions: OPENAI_EXPLICIT_MODE } },
      type: "text",
    })),
  });

  logInfo(`Sent ${group.length} judgments to OpenAI batch ${batch.id}`);

  return {
    batch: { id: batch.id, provider: batch.provider, version: batch.version },
    keys: group.map(([key]) => key),
  };
}

async function startPendingBatches(taskId: string, store: BatchStore): Promise<BatchStore> {
  const queued = new Set(store.batches.flatMap((entry) => entry.keys));
  const unsent = [...pending].filter(([key]) => !answers.has(key) && !queued.has(key));

  if (unsent.length === 0) {
    return store;
  }

  const started = await Promise.all(groupBySchema(unsent).map((group) => startJudgeBatch(group)));
  const next = { ...store, batches: [...store.batches, ...started] };

  await saveBatchStore(taskId, next);
  return next;
}

async function collectBatch(entry: BatchStore["batches"][number]): Promise<[string, Answer][]> {
  const items = await Array.fromAsync(
    getBatchResults({ batch: entry.batch, provider: directOpenAI }),
  );

  return items.flatMap((item) => {
    if (item.type !== "text" || item.status !== "succeeded") {
      logError(`Judgment ${item.id} ${item.status}: ${"error" in item ? item.error?.message : ""}`);
      return [];
    }

    const usage = toTokenUsage(item.usage);
    recordCalls([{ modelId: SCORING_JUDGE_MODEL_ID, serviceTier: "batch", usage }]);
    return [[item.id, { text: item.text, usage }]];
  });
}

async function checkBatch(entry: BatchStore["batches"][number]) {
  const status = await getBatchStatus({ batch: entry.batch, provider: directOpenAI });

  if (status.status === "pending") {
    const total = Math.max(status.requestCounts?.total ?? 0, entry.keys.length);
    return { answered: [], progress: `${status.requestCounts?.completed ?? 0}/${total}` };
  }

  if (status.status === "failed") {
    logError(`OpenAI batch ${entry.batch.id} failed: ${status.error?.message ?? status.rawStatus}`);
    return { answered: [], progress: null };
  }

  return { answered: await collectBatch(entry), progress: null };
}

async function waitForBatches(taskId: string, store: BatchStore): Promise<BatchStore> {
  if (store.batches.length === 0) {
    return store;
  }

  const checked = await Promise.all(store.batches.map((entry) => checkBatch(entry)));

  const next: BatchStore = {
    answers: { ...store.answers, ...Object.fromEntries(checked.flatMap((item) => item.answered)) },
    batches: store.batches.filter((_entry, index) => checked[index]?.progress),
  };

  await saveBatchStore(taskId, next);

  if (next.batches.length === 0) {
    return next;
  }

  const progress = checked.flatMap((item) => (item.progress ? [item.progress] : []));

  logInfo(
    `Waiting for the judge's batches (${progress.join(", ")} answered). Stopping is safe: a rerun picks them up.`,
  );

  await wait(BATCH_POLL_MS);
  return waitForBatches(taskId, next);
}

/**
 * Sends the judgments the last pass asked for, then waits until every batch this task started has
 * ended. Items a batch failed or let expire stay unanswered, so the next run sends them again.
 * Returns how many new answers arrived.
 */
export async function settleJudgeBatches(taskId: string): Promise<number> {
  const stored = await loadBatchStore(taskId);
  const store = await waitForBatches(taskId, await startPendingBatches(taskId, stored));

  answers = new Map(Object.entries(store.answers));
  pending.clear();

  return answers.size - Object.keys(stored.answers).length;
}
