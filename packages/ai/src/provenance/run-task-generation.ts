import { randomUUID } from "node:crypto";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { type PromptTrainingInput, runUnderPromptTrainingRule } from "../data-protection";
import { zoonkDefaultProvider } from "../gateway";
import { type AiGenerationContext } from "./ai-generation-event";
import { captureAiGeneration } from "./ai-generation-sink";
import { collectRunCalls, collectStreamCalls } from "./billed-calls";
import {
  type FinishedGeneration,
  type GenerationStep,
  type StreamedGeneration,
  type TaskProvenance,
  buildTaskProvenance,
} from "./task-provenance";

export type TaskGenerationInput = {
  analytics?: AiGenerationContext;
  /** A manual version for changes the system prompt text doesn't show. */
  promptVersion?: string;
  systemPrompt: string;
  /** Matches the task's eval id. */
  task: string;
};

export type TaskRunDetails = {
  generatedAt: string;
  latencyMs: number;
  promptVersion: string;
  runId: string;
};

export function startTaskRun({
  analytics,
  promptVersion,
  systemPrompt,
  task,
}: TaskGenerationInput) {
  // Text, streams and images all start here, before the SDK resolves a model by name.
  globalThis.AI_SDK_DEFAULT_PROVIDER ??= zoonkDefaultProvider;

  const runId = randomUUID();
  const startedAt = performance.now();
  const version = getPromptVersion({ systemPrompt, version: promptVersion });

  return {
    async finish(
      build: (details: TaskRunDetails) => TaskProvenance,
      failed?: true,
    ): Promise<TaskProvenance> {
      const provenance = build({
        generatedAt: new Date().toISOString(),
        latencyMs: Math.round(performance.now() - startedAt),
        promptVersion: version,
        runId,
      });

      await captureAiGeneration({ context: analytics, failed, provenance, task });

      return provenance;
    },
    promptVersion: version,
    runId,
  };
}

/** A call that failed before its provider answered: its model as requested, its usage unknown. */
function unbilledStep(model: string): GenerationStep {
  return {
    model: { modelId: model, provider: "gateway" },
    providerMetadata: undefined,
    response: { modelId: model },
    usage: {
      inputTokenDetails: {
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
        noCacheTokens: undefined,
      },
      inputTokens: undefined,
      outputTokenDetails: { reasoningTokens: undefined, textTokens: undefined },
      outputTokens: undefined,
      totalTokens: undefined,
    },
  };
}

function startTaskGeneration(input: TaskGenerationInput) {
  const run = startTaskRun(input);

  const finish = (generation: FinishedGeneration, failed?: true) =>
    run.finish((details) => buildTaskProvenance({ ...details, generation }), failed);

  /**
   * A failed run has no answer to read its calls from, so it logs the ones the provider billed, or,
   * with the `requested` model, one that failed before any was billed.
   */
  const finishFailed = async (billed: readonly GenerationStep[], requested?: string) => {
    const steps = billed.length === 0 && requested ? [unbilledStep(requested)] : billed;
    const finalStep = steps.at(-1);

    if (finalStep) {
      await finish({ finalStep, steps }, true);
    }
  };

  return {
    attempt: async <T>(work: () => Promise<T>): Promise<T> => {
      const billed: GenerationStep[] = [];

      return collectRunCalls(billed, work).catch(async (error: unknown) => {
        await finishFailed(billed);
        throw error;
      });
    },
    finish,
    finishFailed,
    promptVersion: run.promptVersion,
    runId: run.runId,
  };
}

/** For a task that logs its own answer: logs what `work` was billed for when it throws. */
export function logBilledCallsWhenFailed<T>(
  input: TaskGenerationInput,
  work: () => Promise<T>,
): Promise<T> {
  return startTaskGeneration(input).attempt(work);
}

/**
 * `provenance` resolves once the stream ends, whether or not its output passes, and rejects when
 * it fails, after logging the failed run: the calls it was billed for, or one call of the `model`
 * it requested when it failed before any. Streamed runs always keep the no-training filter.
 */
export function streamTaskGeneration<TGeneration extends StreamedGeneration>({
  model,
  stream,
  ...input
}: TaskGenerationInput & { model: string; stream: () => TGeneration }) {
  const run = startTaskGeneration(input);
  const billed: GenerationStep[] = [];
  const generation = collectStreamCalls(billed, stream);

  const provenance = Promise.all([generation.finalStep, generation.steps]).then(
    ([finalStep, steps]) =>
      run.finish(
        { finalStep, steps },
        finalStep.finishReason === "content-filter" ? true : undefined,
      ),
    async (error: unknown) => {
      await run.finishFailed(billed, model);
      throw error;
    },
  );

  // A failed stream rejects this too; nothing else may be waiting for it.
  // oxlint-disable-next-line zoonk/no-silent-catch -- The stream's own consumer decides its failure; this only keeps an unread rejection from crashing.
  void provenance.catch(() => null);

  return { generation, promptVersion: run.promptVersion, provenance, runId: run.runId };
}

export async function runTaskGeneration<TGeneration extends FinishedGeneration>({
  generate,
  libraryInput,
  ...input
}: TaskGenerationInput &
  PromptTrainingInput & {
    generate: (rule: { promptTraining: boolean }) => Promise<TGeneration>;
  }): Promise<{ provenance: TaskProvenance; result: TGeneration }> {
  const run = startTaskGeneration(input);

  const result = await run.attempt(() =>
    runUnderPromptTrainingRule({
      contentScope: input.analytics?.contentScope,
      generate,
      libraryInput,
    }),
  );

  const provenance = await run.finish(result);

  return { provenance, result };
}
