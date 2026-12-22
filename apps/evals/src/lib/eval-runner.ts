import path from "node:path";
import { RUNS_PER_TEST_CASE, getTaskById } from "@/tasks";
import { logInfo, reportFailure } from "@zoonk/utils/logger";
import { hashJson } from "./comparisons/identity";
import { readOptionalText, writeBytes } from "./comparisons/storage";
import { settleWithCheckpoints } from "./concurrency";
import { getModelById, onlyClassifies } from "./models";
import { findTestCaseForOutput, loadModelOutputs } from "./output-loader";
import { PaidScoringOffError } from "./paid-scoring";
import { meterAttempt } from "./spend-meter";
import { getTestCaseRunIds } from "./test-case-runs";
import {
  type ModelCall,
  type ModelOutputs,
  type OutputEntry,
  type RegisteredTask,
  type ScoredResult,
  type ScoredTaskResults,
  type TaskEvalResults,
  type TaskScoreResult,
  type TestCase,
} from "./types";

const EVAL_RESULTS_DIR = path.join(process.cwd(), "eval-results");
const RESULTS_DIR = path.join(EVAL_RESULTS_DIR, "results");

function getResultsFilePath(taskId: string, modelId: string): string {
  const modelPath = modelId.replaceAll("/", "-");
  return path.join(RESULTS_DIR, taskId, `${modelPath}.json`);
}

export async function loadScores(taskId: string, modelId: string) {
  const data = await readOptionalText(getResultsFilePath(taskId, modelId));

  const saved =
    data === null ? { modelId, results: [], taskId } : (JSON.parse(data) as ScoredTaskResults);

  // Before attempts were metered, only an accepted score kept its judge's usage.
  const scoringCalls =
    saved.scoringCalls ??
    saved.results.flatMap(({ judge, testCase }) =>
      judge ? [{ calls: [judge], testCaseId: testCase.id }] : [],
    );

  return { ...saved, scoringCalls };
}

export async function loadExistingScoredResults(taskId: string, modelId: string) {
  const { results } = await loadScores(taskId, modelId);
  return results;
}

async function saveScoredResults(taskResults: ScoredTaskResults) {
  const filePath = getResultsFilePath(taskResults.taskId, taskResults.modelId);
  await writeBytes(filePath, JSON.stringify(taskResults, null, 2), true);
}

export async function removeModelResultRuns({
  modelId,
  runIds,
  taskId,
}: {
  modelId: string;
  runIds: ReadonlySet<string>;
  taskId: string;
}): Promise<void> {
  const saved = await loadScores(taskId, modelId);
  const results = saved.results.filter((result) => !runIds.has(result.testCase.id));
  const scoringCalls = saved.scoringCalls.filter((run) => !runIds.has(run.testCaseId));

  if (
    results.length !== saved.results.length ||
    scoringCalls.length !== saved.scoringCalls.length
  ) {
    await saveScoredResults({ ...saved, results, scoringCalls });
  }
}

/** A task people read has no score, only what its code checks found. */
async function runScorer({
  output,
  task,
  testCase,
}: {
  output: string;
  task: RegisteredTask;
  testCase: TestCase;
}): Promise<TaskScoreResult> {
  if (task.score) {
    return task.score({ output, testCase } as never);
  }

  if (!task.codeChecks) {
    throw new Error(`${task.id} has nothing that scores an output.`);
  }

  const { passed, problems, total } = await task.codeChecks({ output, testCase } as never);
  return { codeCheck: { passed, problems, total }, score: null };
}

function describeScore({ classification, codeCheck, listeningReview, score }: TaskScoreResult) {
  if (classification?.labelOnly) {
    return `Label only: ${classification.predicted ?? "missing"}`;
  }

  return (
    listeningReview?.conclusion ??
    (codeCheck ? `Code checks: ${codeCheck.passed}/${codeCheck.total}` : `Score: ${score}`)
  );
}

async function scoreOutput({
  output,
  task,
  testCase,
}: {
  output: OutputEntry;
  task: RegisteredTask;
  testCase: TestCase;
}): Promise<ScoredResult> {
  const scoreResult = await runScorer({ output: output.output, task, testCase });
  logInfo(describeScore(scoreResult));

  const testCaseWithRun: TestCase = { ...testCase, id: output.testCaseId };

  return {
    categoryScores: scoreResult.categoryScores,
    classification: scoreResult.classification,
    codeCheck: scoreResult.codeCheck,
    gradingHash: gradedAgainst(testCase),
    judge: scoreResult.judge,
    listeningReview: scoreResult.listeningReview,
    outputHash: hashJson(output),
    score: scoreResult.score ?? undefined,
    steps: scoreResult.steps,
    testCase: testCaseWithRun,
  };
}

const gradedAgainst = ({ expectations, expected }: TestCase) =>
  hashJson({ expectations, expected });

function scoresOutput(output: OutputEntry, result: ScoredResult): boolean {
  if (result.outputHash) {
    return result.outputHash === hashJson(output);
  }

  // Hashless scores predate recorded inheritance and cannot belong to these new outputs.
  if (output.generation?.inherited !== undefined) {
    return false;
  }

  // Legacy image reviews describe the shared filenames written before generation provenance.
  return !result.imageReview || !output.generation?.sourceHash;
}

function savedResultsFor(outputs: OutputEntry[], results: ScoredResult[]) {
  const byId = new Map(outputs.map((output) => [output.testCaseId, output]));

  return results.flatMap((result) => {
    const output = byId.get(result.testCase.id);
    return output && scoresOutput(output, result) ? [{ output, result }] : [];
  });
}

function scoreState({
  task,
  modelId,
  outputs,
  results,
}: {
  task: RegisteredTask;
  modelId: string;
  outputs: OutputEntry[];
  results: ScoredResult[];
}) {
  const labelOnly = onlyClassifies({ model: getModelById(modelId), task });

  const saved = savedResultsFor(outputs, results);
  const oldInputs = new Set<string>();

  if (labelOnly) {
    const legacy = new Map(saved.map(({ result }) => [result.testCase.id, result.testCase]));

    for (const output of outputs) {
      const current = findTestCaseForOutput({ task, testCaseId: output.testCaseId });
      const previous = legacy.get(output.testCaseId);
      const inputHash = output.caseInputHash ?? (previous && hashJson(previous.userInput));

      if (!current || (inputHash && hashJson(current.userInput) !== inputHash)) {
        oldInputs.add(output.testCaseId);
      }
    }
  }

  const matches = saved.filter(({ result }) => {
    if (
      oldInputs.has(result.testCase.id) ||
      Boolean(result.classification?.labelOnly) !== labelOnly
    ) {
      return false;
    }

    const testCase = findTestCaseForOutput({ task, testCaseId: result.testCase.id });

    return (
      testCase &&
      (task.score || result.codeCheck) &&
      gradedAgainst(testCase) === (result.gradingHash ?? gradedAgainst(result.testCase))
    );
  });

  return { matches, oldInputs };
}

/** Which saved images to generate again depends only on the image, so a changed case keeps it. */
export async function getImageRunsToReplace(task: RegisteredTask, modelOutputs: ModelOutputs) {
  const { modelId, outputs } = modelOutputs;

  const saved = savedResultsFor(outputs, await loadExistingScoredResults(task.id, modelId)).map(
    ({ result }) => result,
  );

  const valid = new Set(
    saved.filter((result) => !result.imageReview).map((result) => result.testCase.id),
  );

  return new Set(
    saved
      .filter((result) => result.imageReview && !valid.has(result.testCase.id))
      .map((result) => result.testCase.id),
  );
}

function scoringTask({ task, modelId }: { task: RegisteredTask; modelId: string }): RegisteredTask {
  const { score } = task;

  if (!score || !onlyClassifies({ model: getModelById(modelId), task })) {
    return task;
  }

  return {
    ...task,
    score: async (params) => {
      const { classification } = await score(params);

      if (!classification) {
        throw new Error(`Missing classification for ${task.id}.`);
      }

      return { classification: { ...classification, labelOnly: true }, score: null };
    },
  };
}

const SCORING_CONCURRENCY = 8;

/** The sampled runs that have an output and no score that still matches it and its case. */
export async function outputsToScore(
  task: RegisteredTask,
  modelId: string,
  runIds: ReadonlySet<string>,
): Promise<OutputEntry[]> {
  if (!task.score && !task.codeChecks) {
    return [];
  }

  const modelOutputs = await loadModelOutputs(task.id, modelId);
  const existingResults = await loadExistingScoredResults(task.id, modelId);
  const outputs = modelOutputs?.outputs ?? [];

  const { matches, oldInputs } = scoreState({ modelId, outputs, results: existingResults, task });
  const savedRuns = new Set(matches.map(({ result }) => result.testCase.id));

  return outputs.filter(
    (output) =>
      runIds.has(output.testCaseId) &&
      !oldInputs.has(output.testCaseId) &&
      !savedRuns.has(output.testCaseId),
  );
}

/**
 * Scores the sampled runs that need it, saving each score as it arrives so a stopped run keeps
 * what it paid for. Returns how many wait for paid scoring.
 */
export async function scoreOutputs(
  registeredTask: RegisteredTask,
  modelId: string,
  runIds: ReadonlySet<string>,
): Promise<{ waiting: number }> {
  const task = scoringTask({ modelId, task: registeredTask });
  const toScore = await outputsToScore(task, modelId, runIds);

  if (toScore.length === 0) {
    return { waiting: 0 };
  }

  logInfo(
    `\nScoring ${toScore.length} outputs for ${task.name} [${modelId.replaceAll(/[\r\n]/gu, "")}]`,
  );

  const saved = await loadScores(task.id, modelId);

  const results = new Map(saved.results.map((result) => [result.testCase.id, result]));
  let waiting = 0;
  let dirty = false;

  const save = async () => {
    if (dirty) {
      dirty = false;
      await saveScoredResults({ ...saved, results: [...results.values()] });
    }
  };

  await settleWithCheckpoints({
    concurrency: SCORING_CONCURRENCY,
    items: toScore,
    run: async (output) => {
      const testCase = findTestCaseForOutput({ task, testCaseId: output.testCaseId });

      if (!testCase) {
        reportFailure("Scoring an eval output failed", {
          error: new Error("Test case not found"),
          key: output.testCaseId,
        });

        return;
      }

      const calls: ModelCall[] = [];

      try {
        const result = await meterAttempt({ calls }, () => scoreOutput({ output, task, testCase }));
        results.set(output.testCaseId, result);
        dirty = true;
      } catch (error) {
        if (error instanceof PaidScoringOffError) {
          waiting += 1;
          return;
        }

        reportFailure("Scoring an eval output failed", { error, key: output.testCaseId });
      } finally {
        if (calls.length > 0) {
          saved.scoringCalls.push({ calls, testCaseId: output.testCaseId });
          dirty = true;
        }
      }
    },
    save,
  });

  return { waiting };
}

function combineOutputsAndResults(
  task: RegisteredTask,
  modelId: string,
  { failedRuns, outputs }: Pick<ModelOutputs, "failedRuns" | "outputs">,
  { results: scoredResults, scoringCalls }: Awaited<ReturnType<typeof loadScores>>,
): TaskEvalResults {
  const results = scoreState({ modelId, outputs, results: scoredResults, task }).matches.map(
    ({ output, result: scored }) => ({
      audioSeconds: output.audioSeconds,
      cacheReadTokens: output.cacheReadTokens,
      cacheWriteTokens: output.cacheWriteTokens,
      calls: output.calls,
      categoryScores: scored.categoryScores,
      classification: scored.classification,
      codeCheck: scored.codeCheck,
      duration: output.duration,
      extraCalls: output.extraCalls,
      imageReview: scored.imageReview,
      images: output.images,
      inputTokens: output.inputTokens,
      judge: scored.judge,
      listeningReview: scored.listeningReview,
      output: output.output,
      outputTokens: output.outputTokens,
      reasoningTokens: output.reasoningTokens,
      ...(task.score && { score: scored.score, steps: scored.steps }),
      testCase: scored.testCase,
    }),
  );

  const ids = new Set(outputs.map((output) => output.testCaseId));

  return {
    failedRuns,
    modelId,
    outputs,
    results,
    scoringCalls: scoringCalls.flatMap((run) => (ids.has(run.testCaseId) ? run.calls : [])),
    taskId: task.id,
  };
}

export async function getTaskResults(
  taskId: string,
  modelId: string,
  runIds?: ReadonlySet<string>,
): Promise<TaskEvalResults | null> {
  const task = getTaskById(taskId);

  if (!task) {
    return null;
  }

  const currentRunIds =
    runIds ??
    new Set(getTestCaseRunIds({ runsPerTestCase: RUNS_PER_TEST_CASE, testCases: task.testCases }));

  const modelOutputs = await loadModelOutputs(taskId, modelId);

  if (!modelOutputs) {
    return null;
  }

  return combineOutputsAndResults(
    task,
    modelId,
    {
      failedRuns: modelOutputs.failedRuns?.filter((run) => currentRunIds.has(run.testCaseId)),
      outputs: modelOutputs.outputs.filter((output) => currentRunIds.has(output.testCaseId)),
    },
    await loadScores(taskId, modelId),
  );
}
