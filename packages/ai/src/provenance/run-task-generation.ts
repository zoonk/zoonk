import { randomUUID } from "node:crypto";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { getAiLock } from "../ai-lock";
import { type PromptTrainingInput, runUnderPromptTrainingRule } from "../data-protection";
import { zoonkDefaultProvider } from "../gateway";
import { type AiGenerationContext } from "./ai-generation-event";
import { captureAiGeneration, captureUnansweredCall } from "./ai-generation-sink";
import { collectRunCalls } from "./billed-calls";
import { getCurrentHold } from "./hold";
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

  return startModelRun({
    analytics,
    promptVersion: getPromptVersion({ systemPrompt, version: promptVersion }),
    task,
  });
}

export function startModelRun({
  analytics,
  promptVersion,
  task,
}: Pick<TaskGenerationInput, "analytics" | "task"> & { promptVersion: string }) {
  const runId = randomUUID();
  const startedAt = performance.now();
  const holdId = analytics?.holdId ?? getCurrentHold();
  const lock = getAiLock();
  const schoolId = lock && "schoolId" in lock ? lock.schoolId : undefined;

  const event = {
    context: holdId || schoolId ? { ...analytics, holdId, schoolId } : analytics,
    task,
  };

  const steps: GenerationStep[] = [];
  const spentOn = analytics?.spentOn;
  const attempt: { model?: string; started?: Promise<void> } = {};

  function details(): TaskRunDetails {
    return {
      generatedAt: new Date().toISOString(),
      latencyMs: Math.round(performance.now() - startedAt),
      promptVersion,
      runId,
    };
  }

  function unanswered(model: string): TaskProvenance {
    return {
      ...details(),
      model,
      provider: model.startsWith("azure/") ? "azure" : "gateway",
      requestedModel: model,
      usage: {},
    };
  }

  function start(model: string) {
    attempt.model ??= model;

    attempt.started ??= captureUnansweredCall({
      ...event,
      pending: true,
      provenance: unanswered(model),
    });

    return attempt.started;
  }

  async function finish(build: (input: TaskRunDetails) => TaskProvenance, failed?: true) {
    await attempt.started;
    const provenance = build(details());
    await captureAiGeneration({ ...event, failed, provenance });
    return provenance;
  }

  function finishGeneration(generation: FinishedGeneration, failed?: true) {
    return finish((input) => buildTaskProvenance({ ...input, generation }), failed);
  }

  async function fail(model = attempt.model): Promise<void> {
    await attempt.started;
    const finalStep = steps.at(-1);

    if (finalStep) {
      await finishGeneration({ finalStep, steps }, true);
    } else if (model) {
      await captureUnansweredCall({ ...event, failed: true, provenance: unanswered(model) });
    }
  }

  return {
    async attempt<T>(work: () => Promise<T>, model?: string): Promise<T> {
      if (model) {
        await start(model);
      }

      try {
        return await collectRunCalls({ spentOn, start, steps }, work);
      } catch (error) {
        await fail();
        throw error;
      }
    },
    fail,
    finish,
    finishGeneration,
    promptVersion,
    runId,
    stream: <T>(work: () => T) => collectRunCalls({ spentOn, start, steps }, work),
  };
}

export type TaskRun = ReturnType<typeof startModelRun>;

/** Output validation can fail after a billed stream ends. Keep its usage available either way. */
export function streamTaskGeneration<
  TGeneration extends StreamedGeneration & {
    finishReason: PromiseLike<string>;
    output: PromiseLike<unknown>;
  },
>({ model, stream, ...input }: TaskGenerationInput & { model: string; stream: () => TGeneration }) {
  const run = startTaskRun(input);
  const generation = run.stream(stream);

  const valid = Promise.resolve(generation.output).then(
    () => true,
    () => false,
  );

  const provenance = Promise.all([
    generation.finalStep,
    generation.steps,
    generation.finishReason,
    valid,
  ]).then(
    ([finalStep, steps, reason, parsed]) => {
      const failed =
        !parsed ||
        reason === "error" ||
        finalStep.finishReason === "content-filter" ||
        reason === "content-filter" ||
        (reason === "other" && finalStep.finishReason === "tool-calls");

      return run.finishGeneration({ finalStep, steps }, failed || undefined);
    },
    async (error: unknown) => {
      await run.fail(model);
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
}: TaskGenerationInput & PromptTrainingInput & { generate: () => Promise<TGeneration> }): Promise<{
  provenance: TaskProvenance;
  result: TGeneration;
}> {
  const run = startTaskRun(input);

  const result = await run.attempt(() =>
    runUnderPromptTrainingRule({
      contentScope: input.analytics?.contentScope,
      generate,
      libraryInput,
    }),
  );

  const provenance = await run.finishGeneration(result);

  return { provenance, result };
}
