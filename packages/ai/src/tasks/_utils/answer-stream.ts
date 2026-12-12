import { logWarning } from "@zoonk/utils/logger";
import { StreamProviderError } from "ai";

/**
 * OpenAI can send a 503 "overloaded" event after an answer's first words, which neither the SDK's
 * `maxRetries` (it covers a 503 before any output) nor the gateway's fallback models cover, so the
 * learner's answer stopped halfway. A stream retry reruns only the step that failed. Words already
 * streamed can repeat, and the saved answer replaces them when it ends.
 */
const STREAM_RETRIES = 2;

/**
 * An answer ends, saved or failed, long before the platform stops the function, so a stalled
 * provider or tool never leaves the learner on "Thinking…". The SDK stops waiting for a tool that
 * ignores the abort.
 */
export const ANSWER_DEADLINE_MS = 90_000;

/** A model that sends nothing this long, before its first word or between two, has stalled. */
const MODEL_SILENCE_MS = 30_000;

type ToolDeadlines = Record<`${string}Ms`, number>;
type ToolCallEvent = { toolCall: { toolCallId: string; toolName: string } };

function describeReason(reason: unknown): string {
  return reason instanceof Error ? `${reason.name}: ${reason.message}` : typeof reason;
}

/**
 * For an answer a learner waits for. A provider error's message and data can hold the prompt, so
 * only what failed is logged; a 503 after the first words is logged even when the answer recovers,
 * so a burst of them shows. A stopped answer logs how far it got and the tools still running, so
 * the next stall names its step. These are warnings: the caller that saves the answer reports one
 * that ended without it.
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
    },
    onToolExecutionEnd: ({ toolCall }: ToolCallEvent) => {
      runningTools.delete(toolCall.toolCallId);
    },
    onToolExecutionStart: ({ toolCall }: ToolCallEvent) => {
      runningTools.set(toolCall.toolCallId, toolCall.toolName);
    },
    streamRetries: STREAM_RETRIES,
    timeout: {
      chunkMs: MODEL_SILENCE_MS,
      firstChunkMs: MODEL_SILENCE_MS,
      tools,
      totalMs: ANSWER_DEADLINE_MS,
    },
  };

  return { options, wroteWords: () => progress.wroteWords };
}
