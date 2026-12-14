import path from "node:path";
import { RUNS_PER_TEST_CASE, getTaskById } from "@/tasks";
import { logInfo, reportFailure } from "@zoonk/utils/logger";
import { hashJson } from "./comparisons/identity";
import { readOptionalText, writeBytes } from "./comparisons/storage";
import { settleWithCheckpoints } from "./concurrency";
import { JudgmentPendingError } from "./judge";
import { getModelById, onlyClassifies } from "./models";
import { findTestCaseForOutput, loadModelOutputs } from "./output-loader";
import { generateScore } from "./score";
import { getTestCaseRunIds } from "./test-case-runs";
import {
  type ModelOutputs,
  type OutputEntry,
  type RegisteredTask,
  type ScoredResult,
  type ScoredTaskResults,
  type TaskEvalResults,
  type TaskScoreResult,
  type TestCase,
  getJudgeExpectations,
} from "./types";

const EVAL_RESULTS_DIR = path.join(process.cwd(), "eval-results");
const RESULTS_DIR = path.join(EVAL_RESULTS_DIR, "results");

function getResultsFilePath(taskId: string, modelId: string): string {
  const modelPath = modelId.replaceAll("/", "-");
  return path.join(RESULTS_DIR, taskId, `${modelPath}.json`);
}

export async function loadExistingScoredResults(
  taskId: string,
  modelId: string,
): Promise<ScoredResult[]> {
  const data = await readOptionalText(getResultsFilePath(taskId, modelId));
  return data === null ? [] : (JSON.parse(data) as ScoredTaskResults).results;
}

async function saveScoredResults(taskId: string, modelId: string, results: ScoredResult[]) {
  const taskResults: ScoredTaskResults = { modelId, results, taskId };

  const filePath = getResultsFilePath(taskId, modelId);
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
  const results = await loadExistingScoredResults(taskId, modelId);

  if (results.length === 0) {
    return;
  }

  await saveScoredResults(
    taskId,
    modelId,
    results.filter((result) => !runIds.has(result.testCase.id)),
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
  const criteria = task.criteria ?? [];

  const scoreResult: TaskScoreResult = task.score
    ? await task.score({ criteria, output: output.output, testCase } as never)
    : await generateScore({
        criteria,
        expectations: getJudgeExpectations(testCase),
        output: output.output,
        prompt: output.userPrompt,
      });

  logInfo(
    scoreResult.classification?.labelOnly
      ? `Label only: ${scoreResult.classification.predicted ?? "missing"}`
      : (scoreResult.listeningReview?.conclusion ?? `Score: ${scoreResult.score}`),
  );

  const testCaseWithRun: TestCase = { ...testCase, id: output.testCaseId };

  return {
    categoryScores: scoreResult.categoryScores,
    classification: scoreResult.classification,
    codeCheck: scoreResult.codeCheck,
    itemsScored: scoreResult.itemsScored,
    judge: scoreResult.judge,
    keyFlaws: scoreResult.keyFlaws,
    listeningReview: scoreResult.listeningReview,
    outputHash: hashJson(output),
    problems: scoreResult.problems,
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
    return testCase && gradedAgainst(testCase) === gradedAgainst(result.testCase);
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

/**
 * Scores the sampled runs that have an output and no current score, saving each score as it
 * arrives so a stopped run keeps what it paid for. Returns how many still wait for the judge.
 */
/** The sampled runs that have an output and no score that still matches it and its case. */
export async function outputsToScore(
  task: RegisteredTask,
  modelId: string,
  runIds: ReadonlySet<string>,
): Promise<OutputEntry[]> {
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
 * what it paid for. Returns how many still wait for the judge.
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

  const existingResults = await loadExistingScoredResults(task.id, modelId);
  const scored: ScoredResult[] = [];
  let saved = 0;
  let waiting = 0;

  const save = async () => {
    if (scored.length === saved) {
      return;
    }

    const snapshot = [...scored];
    const rescored = new Set(snapshot.map((result) => result.testCase.id));

    await saveScoredResults(task.id, modelId, [
      ...existingResults.filter((result) => !rescored.has(result.testCase.id)),
      ...snapshot,
    ]);

    saved = snapshot.length;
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

      try {
        scored.push(await scoreOutput({ output, task, testCase }));
      } catch (error) {
        if (error instanceof JudgmentPendingError) {
          waiting += 1;
          return;
        }

        reportFailure("Scoring an eval output failed", { error, key: output.testCaseId });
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
  scoredResults: ScoredResult[],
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
      itemsScored: scored.itemsScored,
      judge: scored.judge,
      keyFlaws: scored.keyFlaws,
      listeningReview: scored.listeningReview,
      output: output.output,
      outputTokens: output.outputTokens,
      problems: scored.problems,
      reasoningTokens: output.reasoningTokens,
      score: scored.score,
      steps: scored.steps,
      testCase: scored.testCase,
    }),
  );

  return { failedRuns, modelId, outputs, results, taskId: task.id };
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

  const scoredResults = await loadExistingScoredResults(taskId, modelId);

  return combineOutputsAndResults(
    task,
    modelId,
    {
      failedRuns: modelOutputs.failedRuns?.filter((run) => currentRunIds.has(run.testCaseId)),
      outputs: modelOutputs.outputs.filter((output) => currentRunIds.has(output.testCaseId)),
    },
    scoredResults.filter((result) => currentRunIds.has(result.testCase.id)),
  );
}
