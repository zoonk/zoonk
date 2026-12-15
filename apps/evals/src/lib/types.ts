import { type GatewayCharge } from "@zoonk/ai/pricing/call-cost";
import { type BilledCall } from "@zoonk/ai/provenance/billed-calls";
import { type Reasoning, type TaskId } from "@zoonk/ai/provider-options";
import z from "zod";
import { type RequiredLanguage } from "./case-languages";
import { type TaskPriorities } from "./comparisons/schemas";

const MIN_SCORE = 6;

const stepSchema = z.object({
  conclusion: z.string(),
  kind: z.enum(["majorErrors", "minorErrors", "potentialImprovements"]),
  score: z.number().min(MIN_SCORE).max(10),
});

const scoreSchema = z.object({ steps: z.array(stepSchema) });

const judgeCategoryScoreSchema = z.object({
  categoryId: z.string(),
  reasoning: z.string(),
  score: z.number().min(1).max(10),
});

export const categorizedScoreSchema = scoreSchema.extend({
  categoryScores: z.array(judgeCategoryScoreSchema),
});

export const keyFlawSchema = z.object({
  itemLocator: z.string(),
  keyedAnswer: z.string(),
  kind: z.enum(["wrongKey", "noCorrectOption", "twoDefensible", "factualError"]),
  workedAnswer: z.string(),
});

export type KeyFlaw = z.infer<typeof keyFlawSchema>;

type Score = z.infer<typeof scoreSchema>;
export type ScoreStep = z.infer<typeof stepSchema>;
export type JudgeCategoryScore = z.infer<typeof judgeCategoryScoreSchema>;

/** What readers, and the judge when asked, look for in a task's output. */
export type Criterion = { expectations: string; id: string; label: string };

/** An image task's rubric: the image judge scores each category and weighs them. */
export type ScoreCategory = Criterion & { weight: number };

type JudgeProblem = { criterion: string; problem: string; severity: "major" | "minor" };

type CodeCheckSummary = { passed: number; problems: string[]; total: number };

export type CategoryScore = JudgeCategoryScore & { label: string; weight: number };

export type TestCase<TExpected = unknown, TInput = Record<string, unknown>> = {
  id: string;
  userInput: TInput;
  expectations?: string;
  expected?: TExpected;
  language?: string;
  origin?: "production";
};

export type LatencyBudget = { p50: number; p95: number };

export function getJudgeExpectations(testCase: TestCase): string {
  if (!testCase.expectations) {
    throw new Error(`Test case ${testCase.id} requires expectations for judge-based scoring.`);
  }

  return testCase.expectations;
}

type TaskUsage = {
  audioSeconds?: number;
  images?: number;
  inputTokens: number | undefined;
  outputTokens: number | undefined;
  inputTokenDetails?: { cacheReadTokens: number | undefined; cacheWriteTokens: number | undefined };
  outputTokenDetails?: { reasoningTokens: number | undefined };
};

export type TokenUsage = {
  audioSeconds?: number;
  images?: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
};

export function toTokenUsage(usage: TaskUsage): TokenUsage {
  return {
    audioSeconds: usage.audioSeconds,
    cacheReadTokens: usage.inputTokenDetails?.cacheReadTokens,
    cacheWriteTokens: usage.inputTokenDetails?.cacheWriteTokens,
    images: usage.images,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens,
  };
}

type TaskResult<T = unknown> = {
  data: T;
  /** Attach verification evidence once the task's measured work is complete. */
  withEvidence?: () => Promise<T>;
  usage: TaskUsage;
  userPrompt: string;
  systemPrompt: string;
  initialPrompt?: { systemPrompt: string; userPrompt: string };
  probabilities?: Record<string, number>;
  /** A realtime task's wait from each cue to the reply's first words, kept apart from what readers see. */
  replyLatencyMs?: (number | null)[];
};

export type ClassificationOutcome = {
  expected: string;
  predicted: string | null;
  labelOnly?: true;
};

export type ModelCall = {
  batchItem?: string;
  costUsd?: number | null;
  gatewayCharge?: GatewayCharge;
  modelId: string;
  serviceTier?: string;
  speed?: "fast";
  usage: TokenUsage;
};

export function toModelCall({
  gatewayCharge,
  model,
  serviceTier,
  speed,
  usage,
}: Omit<BilledCall, "extra">): ModelCall {
  return {
    gatewayCharge,
    modelId: model,
    serviceTier,
    speed,
    usage: {
      cacheReadTokens: usage.cacheReadTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      inputTokens: usage.inputTokens ?? 0,
      outputTokens: usage.outputTokens ?? 0,
      reasoningTokens: usage.reasoningTokens,
    },
  };
}

/** `version` is unset on scores from before the judge read each task's criteria. */
export type JudgeRun = ModelCall & { version?: number };

type ListeningReview = { audioPath: string; conclusion: string };

export type TaskScoreResult = {
  score: number | null;
  steps?: Score["steps"];
  categoryScores?: CategoryScore[];
  classification?: ClassificationOutcome;
  codeCheck?: CodeCheckSummary;
  judge?: JudgeRun;
  problems?: JudgeProblem[];
  keyFlaws?: KeyFlaw[];
  itemsScored?: number;
  listeningReview?: ListeningReview;
};

type TaskScoreParams<TExpected = unknown> = { output: string; testCase: TestCase<TExpected> };

/** A scorer that calls the judge hands it `criteria`, the task's own. */
export type TaskScorer<TExpected = unknown> = (
  params: TaskScoreParams<TExpected> & { criteria: Criterion[] },
) => Promise<TaskScoreResult> | TaskScoreResult;

/** What code checked in an output, out of `total` parts, before any judge reads it. */
export type CodeCheckResult = {
  blockingProblems?: string[];
  criteria?: string[];
  passed: number;
  total: number;
  problems: string[];
  judgedOutput: string;
  keyFlawLocators?: string[];
  keySolveOutput?: string;
};

export type TaskCodeChecks<TExpected = unknown> = (
  params: TaskScoreParams<TExpected>,
) => Promise<CodeCheckResult> | CodeCheckResult;

type TaskGenerateInput<TInput> = TInput & {
  model: string;
  runId: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
};

export type EvalResult = TokenUsage & {
  testCase: TestCase;
  output: string;
  extraCalls?: ModelCall[];
  calls?: ModelCall[];
  score?: number;
  steps?: Score["steps"];
  categoryScores?: CategoryScore[];
  classification?: ClassificationOutcome;
  codeCheck?: CodeCheckSummary;
  judge?: JudgeRun;
  keyFlaws?: KeyFlaw[];
  itemsScored?: number;
  listeningReview?: ListeningReview;
  imageReview?: string;
  problems?: JudgeProblem[];
  duration: number;
};

export type TaskEvalResults = {
  taskId: TaskId;
  modelId: string;
  results: EvalResult[];
  scoringCalls?: ModelCall[];
  outputs: OutputEntry[];
  failedRuns?: FailedRun[];
};

/** A case set in its language's own country leaves `country` out. */
export type OptionalCountry<T extends { country: string | null }> = Omit<T, "country"> & {
  country?: string | null;
};

/** Execute registry tasks only with their paired test case; the default input type intentionally forbids arbitrary input. */
export type Task<TInput = never, TOutput = unknown, TExpected = unknown> = {
  id: TaskId;
  name: string;
  description: string;
  testCases: TestCase<TExpected, TInput>[];
  generate: (input: TaskGenerateInput<TInput>) => Promise<TaskResult<TOutput>>;
  evaluate?: (input: TaskGenerateInput<TInput>) => Promise<TaskResult<TOutput>>;
  /** The evaluation route answers only part of the generation task. */
  evaluationLabel?: string;
  score?: TaskScorer<TExpected>;
  codeChecks?: TaskCodeChecks<TExpected>;
  readerOutput?: (params: { input: Record<string, unknown>; output: string }) => string;
  requiresAnswerKeyCheck?: true;
  scoreCategories?: ScoreCategory[];
  criteria?: Criterion[];
  priorities: TaskPriorities;
  latencyBudget?: LatencyBudget;
  output?: "image" | "realtime" | "speech" | "transcription";
  skippedLanguages?: Partial<Record<RequiredLanguage, string>>;
};

/** Only invoke generate or score with the test case paired with this type-erased task. */
export type RegisteredTask = Omit<
  Task<never, unknown, never>,
  "codeChecks" | "score" | "testCases"
> & {
  testCases: TestCase[];
  score?: (params: never) => Promise<TaskScoreResult> | TaskScoreResult;
  codeChecks?: (params: never) => Promise<CodeCheckResult> | CodeCheckResult;
};

export type OutputEntry = TokenUsage & {
  caseInputHash?: string;
  generation?: {
    inherited?: boolean;
    model: string;
    reasoning: Reasoning | "unknown" | "mixed";
    sourceHash?: string;
  };
  initialPromptHashes?: { system: string; user: string };
  testCaseId: string;
  output: string;
  /** Calls the eval made around the task, such as a simulated learner: spent, but not run cost. */
  extraCalls?: ModelCall[];
  /** Every call the run made. Unset on outputs saved before runs were metered. */
  calls?: ModelCall[];
  duration: number;
  systemPrompt: string;
  userPrompt: string;
  probabilities?: Record<string, number>;
  replyLatencyMs?: (number | null)[];
};

export type FailureReason = "schema" | "provider" | "other";

export type FailedRun = Pick<OutputEntry, "calls" | "extraCalls" | "testCaseId"> & {
  /** Unset on failures saved before failure reporting. */
  reason?: FailureReason;
  message?: string;
};

export type ModelOutputs = {
  taskId: string;
  modelId: string;
  generatedAt: string;
  outputs: OutputEntry[];
  failedRuns?: FailedRun[];
};

export type ScoredResult = {
  testCase: TestCase;
  /** Unset on results saved before scores were saved; their score comes from `steps`. */
  score?: number;
  steps?: Score["steps"];
  gradingHash?: string;
  outputHash?: string;
  categoryScores?: CategoryScore[];
  classification?: ClassificationOutcome;
  codeCheck?: CodeCheckSummary;
  judge?: JudgeRun;
  keyFlaws?: KeyFlaw[];
  itemsScored?: number;
  listeningReview?: ListeningReview;
  imageReview?: string;
  problems?: JudgeProblem[];
};

export type ScoredTaskResults = {
  taskId: string;
  modelId: string;
  results: ScoredResult[];
  scoringCalls?: { testCaseId: string; calls: ModelCall[] }[];
};
