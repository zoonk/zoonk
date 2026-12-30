import { AsyncLocalStorage } from "node:async_hooks";
import { setTimeout } from "node:timers/promises";
import { type LanguageModelMiddleware, simulateStreamingMiddleware } from "ai";
import { parseReasoning } from "../models";
import { recordCalls } from "../spend-meter";
import { SEAT_TIER } from "../types";
import { askClaudeSeat } from "./claude-seat";
import { askCodexSeat } from "./codex-seat";
import {
  type SeatAnswer,
  type SeatEffort,
  SeatLimitError,
  type SeatPart,
  type SeatQuestion,
} from "./seat-client";

type WrapGenerate = NonNullable<LanguageModelMiddleware["wrapGenerate"]>;
type WrapStream = NonNullable<LanguageModelMiddleware["wrapStream"]>;
type CallParams = Parameters<WrapGenerate>[0]["params"];

const isClaude = (modelId: string) => modelId.startsWith("anthropic/claude-");

/**
 * GPT models that think as much on the ChatGPT plan as on the API. At the same level Sol, Terra and
 * Luna think far less there, which would test a weaker model than learners get.
 */
const SAME_ON_CHATGPT = new Set(["openai/gpt-6.3-astra"]);

/** The seat answers these as the API does once their thinking is off. */
const CAN_STOP_THINKING = new Set(["openai/gpt-6-luna", "openai/gpt-6.1-terra"]);

/** Their thinking can't be switched off, so the AI SDK asks the API for low effort instead. */
const ALWAYS_THINKS = new Set([
  "anthropic/claude-fable-5.1",
  "anthropic/claude-fable-5.2",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-opus-5.6",
  "anthropic/claude-sonnet-5.6",
  "openai/gpt-6.3-astra",
]);

/**
 * The rest think at high when a call names no level (platform.claude.com's effort page and OpenAI's
 * reasoning guide).
 */
const MEDIUM_BY_DEFAULT = new Set([
  "anthropic/claude-haiku-5.5",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-opus-5.6",
  "anthropic/claude-sonnet-5.6",
  "openai/gpt-6.3-astra",
]);

export function hasSeat(modelId: string): boolean {
  return isClaude(modelId) || SAME_ON_CHATGPT.has(modelId);
}

/** The effort the API would answer at, or null when a seat can't match it. */
function toEffort({
  modelId,
  reasoning = "provider-default",
}: {
  modelId: string;
  reasoning: CallParams["reasoning"];
}): SeatEffort | null {
  // Claude's client has no way to stop Haiku's thinking.
  if (reasoning === "none" && !ALWAYS_THINKS.has(modelId)) {
    return CAN_STOP_THINKING.has(modelId) ? "none" : null;
  }

  if (!hasSeat(modelId)) {
    return null;
  }

  if (reasoning === "provider-default") {
    return MEDIUM_BY_DEFAULT.has(modelId) ? "medium" : "high";
  }

  return reasoning === "none" || reasoning === "minimal" ? "low" : reasoning;
}

const paying = new AsyncLocalStorage<true>();

export function payForCalls<T>(work: () => Promise<T>): Promise<T> {
  return paying.run(true, work);
}

/** `payForCalls` for the rest of the script. */
export function payForEveryCall(): void {
  paying.enterWith(true);
}

/**
 * Whether the script's next call goes to a subscription, unless it holds what a seat can't take. The
 * level is a call's own or the one a saved run recorded, which can be "mixed".
 */
export function runsOnSeat({
  modelId,
  reasoning,
}: {
  modelId: string;
  reasoning?: string;
}): boolean {
  const level = parseReasoning(reasoning ?? null) ?? undefined;
  return !paying.getStore() && toEffort({ modelId, reasoning: level }) !== null;
}

/** What both clients open. */
const PICTURE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type UserPart = Extract<CallParams["prompt"][number], { role: "user" }>["content"][number];

function toSeatPart(part: UserPart): SeatPart | null {
  if (part.type === "text") {
    return part.text;
  }

  const { data, mediaType } = part;

  if (data.type !== "data" || !PICTURE_TYPES.has(mediaType)) {
    return null;
  }

  return {
    base64: typeof data.data === "string" ? data.data : Buffer.from(data.data).toString("base64"),
    mediaType,
  };
}

/** Null when it holds what no seat takes, such as a recording. */
function toSeatParts(parts: readonly UserPart[]): SeatPart[] | null {
  const taken = parts.map((part) => toSeatPart(part));
  return taken.every((part) => part !== null) ? taken : null;
}

/**
 * The call as one question to a seat, or null when no seat can ask it as the API would: a
 * recording or another file, a tool, a conversation, or a level it doesn't match.
 */
function toSeatQuestion({
  modelId,
  params,
}: {
  modelId: string;
  params: CallParams;
}): SeatQuestion | null {
  const effort = toEffort({ modelId, reasoning: params.reasoning });
  const turns = params.prompt.filter((message) => message.role !== "system");
  const [turn] = turns;
  const prompt = turns.length === 1 && turn?.role === "user" ? toSeatParts(turn.content) : null;

  const systemPrompt = params.prompt
    .flatMap((message) => (message.role === "system" ? [message.content] : []))
    .join("\n\n");

  // Without instructions of ours, a client uses its own.
  if (!effort || !prompt?.length || !systemPrompt || params.tools?.length) {
    return null;
  }

  const { responseFormat } = params;
  const schema = responseFormat?.type === "json" ? responseFormat.schema : undefined;

  return {
    effort,
    // Claude's client rejects a meta-schema URL.
    jsonSchema: schema && { ...schema, $schema: undefined },
    model: modelId,
    prompt,
    signal: params.abortSignal,
    systemPrompt,
  };
}

const said = new Set<string>();

function sayOnce(line: string): void {
  if (!said.has(line)) {
    said.add(line);
    process.stderr.write(`${line}\n`);
  }
}

/** How long a used-up limit is worth waiting for, instead of paying. */
const LONGEST_WAIT_MS = 4 * 60 * 60 * 1000;

async function askSeat(question: SeatQuestion): Promise<SeatAnswer> {
  const ask = isClaude(question.model) ? askClaudeSeat : askCodexSeat;

  try {
    return await ask(question);
  } catch (error) {
    const resetsAt = error instanceof SeatLimitError ? error.resetsAt : undefined;
    const waitMs = resetsAt ? resetsAt - Date.now() : 0;

    if (!resetsAt || waitMs <= 0 || waitMs > LONGEST_WAIT_MS) {
      throw error;
    }

    sayOnce(
      `${question.model}: waiting for the subscription's reset at ${new Date(resetsAt).toISOString()}.`,
    );

    await setTimeout(waitMs, undefined, { signal: question.signal });
    return ask(question);
  }
}

/** The subscription's answer, or null when the API has to give it. */
async function answerOnSeat({
  model,
  params,
}: Pick<Parameters<WrapGenerate>[0], "model" | "params">): Promise<Awaited<
  ReturnType<WrapGenerate>
> | null> {
  const { modelId } = model;
  const question = paying.getStore() ? null : toSeatQuestion({ modelId, params });

  if (!question) {
    return null;
  }

  try {
    const { text, usage } = await askSeat(question);

    recordCalls([
      {
        modelId,
        serviceTier: SEAT_TIER,
        usage: {
          inputTokens: usage.input,
          outputTokens: usage.output,
          reasoningTokens: usage.reasoning,
        },
      },
    ]);

    return {
      content: [{ text, type: "text" }],
      finishReason: { raw: "end_turn", unified: "stop" },
      providerMetadata: { [SEAT_TIER]: {} },
      response: { modelId },
      usage: {
        inputTokens: {
          cacheRead: undefined,
          cacheWrite: undefined,
          noCache: undefined,
          total: usage.input,
        },
        outputTokens: { reasoning: usage.reasoning, text: undefined, total: usage.output },
      },
      warnings: [],
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    sayOnce(`${modelId}: the subscription didn't answer (${reason}), so the paid API does.`);
    return null;
  }
}

const { wrapStream: sendAtOnce } = simulateStreamingMiddleware();

/** A deadline wants the first words in time, and a seat sends every word at the end. */
const wrapStream: WrapStream = async (options) => {
  const answer = options.params.abortSignal ? null : await answerOnSeat(options);

  return answer && sendAtOnce
    ? sendAtOnce({ ...options, doGenerate: async () => answer })
    : options.doStream();
};

/**
 * An eval asks a subscription we already pay for before the API, with the same model, prompt,
 * schema and effort, and none of the login's memories or settings. The
 * API answers what a seat can't.
 *
 * Never for a call the app makes, which needs an API key
 * (code.claude.com/docs/en/legal-and-compliance, openai.com/policies/usage-policies). Google has no
 * seat, since its terms bar using its client as a backend (antigravity.google/terms).
 */
export const seatMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async (options) => (await answerOnSeat(options)) ?? options.doGenerate(),
  wrapStream,
};
