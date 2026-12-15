import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { directOpenAI } from "@zoonk/ai/direct-providers";
import { OPENAI_BREAKPOINT, OPENAI_EXPLICIT_MODE } from "@zoonk/ai/prompt-cache";
import { logInfo, reportFailure } from "@zoonk/utils/logger";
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
import { recordCalls, recordScoringCall } from "./spend-meter";
import { type JudgeRun, type TokenUsage, toTokenUsage } from "./types";

/**
 * Always the latest Astra. Upgrading it keeps every saved score: scores only point at cases worth
 * reading and never decide, so they're never paid for again to match a new judge. Each score
 * records its judge's model.
 */
export const SCORING_JUDGE_MODEL_ID = "openai/gpt-6.3-astra";

/**
 * Recorded on every score the judge gives, and raised when a change to how it scores makes new
 * scores mean something else, so scores from different versions are never averaged together.
 */
export const SCORING_JUDGE_VERSION = 2;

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
type Answer = { batchItem?: string; text: string; usage: TokenUsage };

const BATCH_POLL_MS = 30_000;

const tokenUsageSchema = z.object({
  cacheReadTokens: z.number().optional(),
  cacheWriteTokens: z.number().optional(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  reasoningTokens: z.number().optional(),
});

const batchStoreSchema = z.object({
  answers: z.record(
    z.string(),
    z.object({ batchItem: z.string().optional(), text: z.string(), usage: tokenUsageSchema }),
  ),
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
const used = new Set<string>();

export function setJudgeMode(next: JudgeMode): void {
  mode = next;
}

/** Every paid scoring call, whatever model makes it, runs only when the run asked for scores. */
export function assertJudging(): void {
  if (mode === "off") {
    throw new JudgmentPendingError("Judging is off: pass --score to judge.");
  }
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
  used.clear();
}

/**
 * An answer is kept only until a pass reads it: a used answer is saved as a score, and one that
 * couldn't become a score is asked for again on the next run instead of failing forever.
 */
export async function forgetUsedAnswers(taskId: string): Promise<void> {
  if (used.size === 0) {
    return;
  }

  const store = await loadBatchStore(taskId);

  const kept = Object.fromEntries(Object.entries(store.answers).filter(([key]) => !used.has(key)));

  await saveBatchStore(taskId, { ...store, answers: kept });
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

  const run = { modelId: SCORING_JUDGE_MODEL_ID, serviceTier: "batch", usage: answer.usage };

  // Several identical requests share one paid answer, even if validation rejects it.
  if (!used.has(key)) {
    recordScoringCall({ ...run, batchItem: answer.batchItem });
    used.add(key);
  }

  return { judge: run, output: schema.parse(JSON.parse(answer.text)) };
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

  assertJudging();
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

/** Each accepted batch is saved before the next is sent, so a failed send never orphans one. */
async function startPendingBatches(taskId: string, store: BatchStore): Promise<BatchStore> {
  const queued = new Set(store.batches.flatMap((entry) => entry.keys));
  const unsent = [...pending].filter(([key]) => !answers.has(key) && !queued.has(key));

  return groupBySchema(unsent).reduce(async (previous, group) => {
    const current = await previous;
    const next = { ...current, batches: [...current.batches, await startJudgeBatch(group)] };
    await saveBatchStore(taskId, next);
    return next;
  }, Promise.resolve(store));
}

async function collectBatch(entry: BatchStore["batches"][number]): Promise<[string, Answer][]> {
  const items = await Array.fromAsync(
    getBatchResults({ batch: entry.batch, provider: directOpenAI }),
  );

  return items.flatMap((item) => {
    if (item.type !== "text" || item.status !== "succeeded") {
      reportFailure("An OpenAI batch judgment got no answer", {
        details: item.status,
        error: "error" in item ? item.error : undefined,
        key: item.id,
      });

      return [];
    }

    const usage = toTokenUsage(item.usage);
    recordCalls([{ modelId: SCORING_JUDGE_MODEL_ID, serviceTier: "batch", usage }]);
    const batchItem = hashJson([entry.batch.id, item.id]);
    return [[item.id, { batchItem, text: item.text, usage }]];
  });
}

async function checkBatch(entry: BatchStore["batches"][number]) {
  const status = await getBatchStatus({ batch: entry.batch, provider: directOpenAI });

  if (status.status === "pending") {
    const total = Math.max(status.requestCounts?.total ?? 0, entry.keys.length);
    return { answered: [], progress: `${status.requestCounts?.completed ?? 0}/${total}` };
  }

  if (status.status === "completed") {
    // A failed download throws with the batch still saved, so a rerun reads it instead of paying.
    return { answered: await collectBatch(entry), progress: null };
  }

  reportFailure("An OpenAI judge batch ended early", {
    details: status.rawStatus,
    error: status.error,
    key: entry.batch.id,
  });

  // An expired or cancelled batch keeps the answers it finished, and may have none to read.
  const answered = await collectBatch(entry).catch((error: unknown) => {
    reportFailure("Reading an ended OpenAI judge batch failed", { error, key: entry.batch.id });
    return [];
  });

  return { answered, progress: null };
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
