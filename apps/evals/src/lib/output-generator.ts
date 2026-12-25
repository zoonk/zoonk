import { stripVTControlCharacters } from "node:util";
import { RUNS_PER_TEST_CASE } from "@/tasks";
import { GatewayError } from "@ai-sdk/gateway";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { type BilledCall } from "@zoonk/ai/provenance/billed-calls";
import { logInfo, logWarning, reportFailure } from "@zoonk/utils/logger";
import { sha256 } from "@zoonk/utils/sha256";
import { APICallError, NoObjectGeneratedError, RetryError } from "ai";
import { generationSourceHash } from "./comparisons/generation-source";
import { hashJson } from "./comparisons/identity";
import { settleWithCheckpoints } from "./concurrency";
import { getFailedRunsCost, priceAtProductionTier } from "./cost";
import { getImageRunsToReplace } from "./eval-runner";
import { isProductionWait, outputWait, runAtProductionTier } from "./eval-tier";
import {
  type ModelConfig,
  assertTakesNewRuns,
  generationModelSettings,
  getModelById,
} from "./models";
import { loadModelOutputs, saveModelOutputs, withImageGeneration } from "./output-loader";
import { meterAttempt } from "./spend-meter";
import { getTestCaseRunId } from "./test-case-runs";
import {
  type FailedRun,
  type FailureReason,
  type ModelCall,
  type ModelOutputs,
  type OutputEntry,
  type RegisteredTask,
  type TestCase,
  toModelCall,
  toTokenUsage,
} from "./types";

/**
 * Few enough calls in flight that one run doesn't queue behind itself at the
 * provider, so p50 and p95 measure the model instead of our own burst.
 */
export const GENERATION_CONCURRENCY = 4;

function getTaskRunner({ model, task }: { model: ModelConfig; task: RegisteredTask }) {
  if (model.kind !== "evaluation") {
    return task.generate;
  }

  if (!task.evaluate) {
    throw new Error(`Task ${task.id} has no evaluation route for ${model.id}.`);
  }

  return task.evaluate;
}

function getTaskRunInput({ model, testCase }: { model: ModelConfig; testCase: TestCase }) {
  return { ...testCase.userInput, ...generationModelSettings(model), useFallback: false };
}

function effectiveReasoning({
  levels,
  model,
}: {
  levels: Set<NonNullable<ModelConfig["reasoning"]>>;
  model: ModelConfig;
}): NonNullable<OutputEntry["generation"]>["reasoning"] {
  if (model.kind !== "generation") {
    return "provider-default";
  }

  return levels.size > 1 ? "mixed" : ([...levels][0] ?? "unknown");
}

type FailedAttempt = {
  billed: BilledCall[];
  calls: ModelCall[];
  testCaseId: string;
  reason: FailureReason;
  message: string;
};

function getFailureReason(error: unknown): FailureReason {
  if (RetryError.isInstance(error)) {
    return getFailureReason(error.lastError);
  }

  if (NoObjectGeneratedError.isInstance(error)) {
    return "schema";
  }

  return APICallError.isInstance(error) || GatewayError.isInstance(error) ? "provider" : "other";
}

function toRunCalls({
  billed,
  calls,
}: Pick<FailedAttempt, "billed" | "calls">): Pick<OutputEntry, "calls" | "extraCalls"> {
  const extraCalls = billed.filter((call) => call.extra).map((call) => toModelCall(call));

  return {
    calls: [...billed.filter((call) => !call.extra).map((call) => toModelCall(call)), ...calls],
    extraCalls: extraCalls.length > 0 ? extraCalls : undefined,
  };
}

/**
 * A failed run keeps its meter, read when the outputs are saved, so a call it started that ends
 * after it failed still counts if it ends before the save.
 */
async function generateOutputForTestCase({
  failed,
  model,
  runNumber,
  sourceHash,
  task,
  testCase,
}: {
  failed: FailedAttempt[];
  model: ModelConfig;
  runNumber: number;
  sourceHash: string;
  task: RegisteredTask;
  testCase: TestCase;
}) {
  logInfo(`Generating output for: ${testCase.id} (run ${runNumber})`);

  const testCaseId = getTestCaseRunId({ runNumber, testCaseId: testCase.id });
  const runTask = getTaskRunner({ model, task });
  const input = { ...getTaskRunInput({ model, testCase }), runId: testCaseId };
  const billed: BilledCall[] = [];
  const calls: ModelCall[] = [];

  const generation = {
    billed,
    levels: new Set<NonNullable<ModelConfig["reasoning"]>>(),
    modelId: input.model,
  };

  const startTime = performance.now();

  const result = await meterAttempt({ calls, generation }, () => runTask(input as never)).catch(
    (error: unknown) => {
      failed.push({
        billed,
        calls,
        message: stripVTControlCharacters(error instanceof Error ? error.message : String(error))
          .replaceAll(/\s+/gu, " ")
          .trim()
          .slice(0, 300),
        reason: getFailureReason(error),
        testCaseId,
      });

      throw error;
    },
  );

  const duration = performance.now() - startTime;
  let data = result.data;

  if (result.withEvidence) {
    try {
      data = await result.withEvidence();
    } catch {
      logWarning(
        `Could not collect evidence for ${testCaseId}. Saving the generated output alone.`,
      );
    }
  }

  return {
    ...toTokenUsage(result.usage),
    ...toRunCalls({ billed, calls }),
    caseInputHash: hashJson(testCase.userInput),
    duration,
    generation: {
      inherited: model.kind === "generation" && !input.reasoning,
      model: input.model,
      reasoning: effectiveReasoning({ levels: generation.levels, model }),
      sourceHash,
    },
    initialPromptHashes: result.initialPrompt
      ? {
          system: sha256(result.initialPrompt.systemPrompt),
          user: sha256(result.initialPrompt.userPrompt),
        }
      : undefined,
    output: JSON.stringify(data, null, 2),
    probabilities: result.probabilities,
    replyLatencyMs: result.replyLatencyMs,
    systemPrompt: result.systemPrompt,
    testCaseId,
    userPrompt: result.userPrompt,
  };
}

export type TestCaseRun = { testCase: TestCase; runNumber: number; replacing: boolean };

function collectTestCaseRuns({
  existingEntries,
  replaceRuns,
  runsPerTestCase,
  testCases,
}: {
  existingEntries: OutputEntry[];
  replaceRuns: ReadonlySet<string>;
  runsPerTestCase: number;
  testCases: TestCase[];
}): TestCaseRun[] {
  const runs: TestCaseRun[] = [];
  const savedIds = new Set(existingEntries.map((entry) => entry.testCaseId));

  for (const testCase of testCases) {
    for (let runNumber = 1; runNumber <= runsPerTestCase; runNumber += 1) {
      const runId = getTestCaseRunId({ runNumber, testCaseId: testCase.id });
      const replacing = replaceRuns.has(runId);

      if (!savedIds.has(runId) || replacing) {
        runs.push({ replacing, runNumber, testCase });
      }
    }
  }

  return runs;
}

function extractSuccessfulOutputs(results: PromiseSettledResult<OutputEntry>[]): OutputEntry[] {
  return results.flatMap((result) => {
    if (result.status === "fulfilled") {
      return [result.value];
    }

    reportFailure("Generating an eval output failed", { error: result.reason });

    return [];
  });
}

function createModelOutputs({
  failed,
  failedRuns = [],
  modelId,
  outputs,
  taskId,
}: {
  failed: FailedAttempt[];
  failedRuns?: FailedRun[];
  modelId: string;
  outputs: OutputEntry[];
  taskId: string;
}): ModelOutputs {
  const allFailedRuns = [
    ...failedRuns,
    ...failed.map(({ billed, calls, message, reason, testCaseId }) => ({
      ...toRunCalls({ billed, calls }),
      message,
      reason,
      testCaseId,
    })),
  ];

  return {
    failedRuns: allFailedRuns.length > 0 ? allFailedRuns : undefined,
    generatedAt: new Date().toISOString(),
    modelId,
    outputs,
    taskId,
  };
}

type GenerationOptions = {
  /** Runs at the task's production tier, redoing saved runs measured at another one. */
  latency?: boolean;
  runsPerTestCase?: number;
};

/** Returns the outputs it wrote, leaving out saved ones and failed runs. */
export async function generateOutputs(
  task: RegisteredTask,
  modelId: string,
  { latency = false, runsPerTestCase = RUNS_PER_TEST_CASE }: GenerationOptions = {},
): Promise<OutputEntry[]> {
  const safeModelId = modelId.replaceAll(/[\r\n]/gu, "");
  const model = getModelById(modelId);

  if (!model) {
    throw new Error(`Model ${safeModelId} not found`);
  }

  assertTakesNewRuns(model);

  const generate = () =>
    generateModelOutputs({ latency, model, runsPerTestCase, safeModelId, task });

  const tiered = latency ? () => runAtProductionTier(task.id, generate) : generate;

  return task.output === "image" ? withImageGeneration(task.id, modelId, tiered) : tiered();
}

function latencyRunsToReplace({
  existingOutputs,
  model,
  taskId,
}: {
  existingOutputs: ModelOutputs;
  model: ModelConfig;
  taskId: RegisteredTask["id"];
}): Set<string> {
  return new Set(
    existingOutputs.outputs
      .filter(
        (entry) =>
          !isProductionWait(outputWait({ modelId: model.gatewayModelId, output: entry, taskId })),
      )
      .map((entry) => entry.testCaseId),
  );
}

/**
 * The runs a generation would make: ones with no saved output, saved images to redo, and for a
 * latency sample the saved runs measured at another tier than production's.
 */
export async function runsToGenerate(
  task: RegisteredTask,
  modelId: string,
  { latency, runsPerTestCase }: Required<GenerationOptions>,
): Promise<{ existingOutputs: ModelOutputs | null; runs: TestCaseRun[] }> {
  const existingOutputs = await loadModelOutputs(task.id, modelId);
  const model = getModelById(modelId);

  const images =
    task.output === "image" && existingOutputs
      ? await getImageRunsToReplace(task, existingOutputs)
      : new Set<string>();

  const replaceRuns =
    latency && existingOutputs && model
      ? images.union(latencyRunsToReplace({ existingOutputs, model, taskId: task.id }))
      : images;

  const runs = collectTestCaseRuns({
    existingEntries: existingOutputs?.outputs ?? [],
    replaceRuns,
    runsPerTestCase,
    testCases: task.testCases,
  });

  return { existingOutputs, runs };
}

async function generateModelOutputs({
  latency,
  model,
  runsPerTestCase,
  safeModelId,
  task,
}: {
  latency: boolean;
  model: ModelConfig;
  runsPerTestCase: number;
  safeModelId: string;
  task: RegisteredTask;
}) {
  const modelId = model.id;
  logInfo(`\nGenerating outputs for task: ${task.name}, model: [${safeModelId}]`);

  logInfo(
    `Total test cases: ${task.testCases.length} (${task.testCases.length * runsPerTestCase} runs)`,
  );

  const { existingOutputs, runs: runsToExecute } = await runsToGenerate(task, modelId, {
    latency,
    runsPerTestCase,
  });

  const existingEntries = existingOutputs?.outputs ?? [];
  const replacing = runsToExecute.filter((run) => run.replacing).length;

  if (replacing > 0) {
    logInfo(
      latency
        ? `Rerunning ${replacing} saved runs at the production tier`
        : `Replacing ${replacing} images without a score`,
    );
  }

  logInfo(`Generating ${runsToExecute.length} new outputs`);

  if (runsToExecute.length === 0) {
    logInfo("All outputs already generated");
    return [];
  }

  const failed: FailedAttempt[] = [];
  const sourceHash = await generationSourceHash(task.id);
  const newOutputs: OutputEntry[] = [];

  const save = () => {
    const writtenRuns = new Set(newOutputs.map((entry) => entry.testCaseId));

    return saveModelOutputs(
      task.id,
      modelId,
      createModelOutputs({
        failed: [...failed],
        failedRuns: existingOutputs?.failedRuns,
        modelId,
        outputs: [
          ...existingEntries.filter((entry) => !writtenRuns.has(entry.testCaseId)),
          ...newOutputs,
        ],
        taskId: task.id,
      }),
    );
  };

  const results = await settleWithCheckpoints({
    concurrency: GENERATION_CONCURRENCY,
    items: runsToExecute,
    run: async ({ testCase, runNumber }) => {
      const output = await generateOutputForTestCase({
        failed,
        model,
        runNumber,
        sourceHash,
        task,
        testCase,
      });

      newOutputs.push(output);
      return output;
    },
    save,
  });

  // Calls a failed run started can end after it failed, so the last save comes after them all.
  await save();
  const generated = extractSuccessfulOutputs(results);
  logInfo(`Saved ${generated.length} new outputs`);

  return generated;
}

export async function generateComparisonRun(args: {
  model: ModelConfig;
  runNumber: number;
  sourceHash: string;
  task: RegisteredTask;
  testCase: TestCase;
}) {
  const failed: FailedAttempt[] = [];

  try {
    return { output: await generateOutputForTestCase({ ...args, failed }) } as const;
  } catch (error) {
    const attempt = failed[0];

    if (!attempt) {
      throw error;
    }

    logWarning(`Generation failed for ${attempt.testCaseId}: ${attempt.message}`);

    return {
      costUsd: getFailedRunsCost({
        failedRuns: [{ testCaseId: attempt.testCaseId, ...toRunCalls(attempt) }],
        prices: GATEWAY_PRICES,
        projection:
          args.model.kind === "generation" ? priceAtProductionTier(args.task.id) : undefined,
      }),
      message: attempt.message || undefined,
      output: null,
      reason: attempt.reason,
    } as const;
  }
}
