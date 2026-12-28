import { logWarning } from "@zoonk/utils/logger";
import { StreamProviderError } from "ai";
import { ANSWER_DEADLINE_MS } from "./answer-deadline";

/** A model that sends nothing this long, before its first word or between two, has stalled. */
const MODEL_SILENCE_MS = 30_000;

/**
 * OpenAI now and then flags an ordinary question (a bar exam's attorney fees, a drug ruling), and
 * answers it when asked again. It says so after the response has started, where the gateway's
 * fallback models no longer apply.
 */
const FLAGGED_PROMPT = "invalid_prompt";

type ToolDeadlines = Record<`${string}Ms`, number>;
type ToolCallEvent = { toolCall: { toolCallId: string; toolName: string } };

function describeReason(reason: unknown): string {
  return reason instanceof Error ? `${reason.name}: ${reason.message}` : typeof reason;
}

/**
 * For an answer a learner waits for. A provider error's message and data can hold the prompt, so
 * only what failed is logged. OpenAI's 503 "overloaded" event before the first word is retried by
 * the SDK under `maxRetries`, so a stream retry on top of it would only multiply the attempts a
 * learner waits through. A stopped answer logs how far it got and the tools still running, so the
 * next stall names its step. These are warnings: the caller that saves the answer reports one that
 * ended without it.
 * `wroteWords` says whether any of the answer's words streamed to the learner.
 */
export function createAnswerStream({ task, tools }: { task: string; tools?: ToolDeadlines }) {
  const runningTools = new Map<string, string>();
  const progress = { wroteWords: false };

  const options = {
    onAbort: ({ reason, steps }: { reason?: unknown; steps: readonly unknown[] }) => {
      logWarning("[AI Answer Stopped]", {
        finishedSteps: steps.length,
        reason: describeReason(reason),
        runningTools: [...runningTools.values()],
        task,
      });
    },
    onChunk: ({ chunk }: { chunk: { text?: string; type: string } }) => {
      progress.wroteWords ||= chunk.type === "text-delta" && Boolean(chunk.text);
    },
    onError: ({ error }: { error: unknown }) => {
      const provider = StreamProviderError.isInstance(error) ? error : null;

      logWarning("[AI Answer Stream Error]", {
        code: provider?.code,
        isRetryable: provider?.isRetryable,
        name: error instanceof Error ? error.name : typeof error,
        statusCode: provider?.statusCode,
        task,
      });

      return { retry: provider?.code === FLAGGED_PROMPT && !progress.wroteWords };
    },
    onToolExecutionEnd: ({ toolCall }: ToolCallEvent) => {
      runningTools.delete(toolCall.toolCallId);
    },
    onToolExecutionStart: ({ toolCall }: ToolCallEvent) => {
      runningTools.set(toolCall.toolCallId, toolCall.toolName);
    },
    // The SDK reads `retry` from `onError`, once per step, only when this is set.
    streamRetries: 0,
    timeout: {
      chunkMs: MODEL_SILENCE_MS,
      firstChunkMs: MODEL_SILENCE_MS,
      tools,
      totalMs: ANSWER_DEADLINE_MS,
    },
  };

  return { options, wroteWords: () => progress.wroteWords };
}
