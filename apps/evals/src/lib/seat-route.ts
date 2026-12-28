import { type LanguageModelMiddleware } from "ai";
import { type SeatEffort, type SeatQuestion, askClaudeSeat } from "./claude-seat";
import { recordCalls } from "./spend-meter";
import { SEAT_TIER } from "./types";

type WrapGenerate = NonNullable<LanguageModelMiddleware["wrapGenerate"]>;
type CallParams = Parameters<WrapGenerate>[0]["params"];

/** The rest reason at high when a call names no level (platform.claude.com's effort page, 28 Dec 2026). */
const MEDIUM_BY_DEFAULT = new Set([
  "anthropic/claude-haiku-5.5",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-opus-5.6",
  "anthropic/claude-sonnet-5.6",
]);

/** Their thinking can't be switched off, so the AI SDK asks the API for low effort instead. */
const ALWAYS_THINKS = new Set([
  "anthropic/claude-fable-5.1",
  "anthropic/claude-fable-5.2",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-opus-5.6",
  "anthropic/claude-sonnet-5.6",
]);

/** The effort the API would answer at, or null when the seat can't: it never switches thinking off. */
function toEffort({
  modelId,
  reasoning = "provider-default",
}: {
  modelId: string;
  reasoning: CallParams["reasoning"];
}): SeatEffort | null {
  if (reasoning === "provider-default") {
    return MEDIUM_BY_DEFAULT.has(modelId) ? "medium" : "high";
  }

  if (reasoning === "none") {
    return ALWAYS_THINKS.has(modelId) ? "low" : null;
  }

  return reasoning === "minimal" ? "low" : reasoning;
}

const claude = { isPaid: false };

export function payForClaude(): void {
  claude.isPaid = true;
}

export function runsOnSeat(modelId: string): boolean {
  return !claude.isPaid && modelId.startsWith("anthropic/");
}

function toText(parts: { text?: string; type: string }[]): string | null {
  return parts.every((part) => part.type === "text")
    ? parts.map((part) => part.text ?? "").join("")
    : null;
}

/**
 * The call as one question to the seat, or null when the seat can't ask it as the API would: a
 * picture, a file, a tool, a conversation, or reasoning switched off.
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
  const prompt = turns.length === 1 && turn?.role === "user" ? toText(turn.content) : null;

  if (!effort || prompt === null || params.tools?.length) {
    return null;
  }

  const { responseFormat } = params;
  const schema = responseFormat?.type === "json" ? responseFormat.schema : undefined;

  return {
    effort,
    // The client's validator rejects a meta-schema URL.
    jsonSchema: schema && { ...schema, $schema: undefined },
    model: modelId,
    prompt,
    signal: params.abortSignal,
    systemPrompt: params.prompt
      .flatMap((message) => (message.role === "system" ? [message.content] : []))
      .join("\n\n"),
  };
}

/**
 * Claude's eval calls run on the subscription we already pay for, with the same model, prompt,
 * schema and effort: Opus scored 9.57 there on 56 `language-lesson-check` cases against 9.61 on the
 * API, and Sonnet 9.91 on 25 `check-sentence-orders` cases against 9.92 (28 Dec 2026). The gateway
 * answers a call the seat can't ask.
 */
export const askSeat: WrapGenerate = async ({ doGenerate, model, params }) => {
  const question = runsOnSeat(model.modelId)
    ? toSeatQuestion({ modelId: model.modelId, params })
    : null;

  if (!question) {
    return doGenerate();
  }

  const { text, usage } = await askClaudeSeat(question);

  recordCalls([
    {
      modelId: model.modelId,
      serviceTier: SEAT_TIER,
      usage: { inputTokens: usage.input, outputTokens: usage.output },
    },
  ]);

  return {
    content: [{ text, type: "text" }],
    finishReason: { raw: "end_turn", unified: "stop" },
    providerMetadata: { [SEAT_TIER]: {} },
    response: { modelId: model.modelId },
    usage: {
      inputTokens: {
        cacheRead: undefined,
        cacheWrite: undefined,
        noCache: undefined,
        total: usage.input,
      },
      outputTokens: { reasoning: undefined, text: undefined, total: usage.output },
    },
    warnings: [],
  };
};
