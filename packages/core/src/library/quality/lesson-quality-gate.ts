import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import {
  type CheckLessonQualityParams,
  checkLessonQuality,
} from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { type ConvertedScreen } from "../steps/written-screens";
import {
  type LessonCheckProblem,
  checkWrittenLesson,
  toReviewedLesson,
} from "./lesson-code-checks";
import { type ColdReadStats, checkColdReads, listColdReads } from "./lesson-cold-read-check";
import { checkLessonPrograms } from "./lesson-program-checks";
import { toReviewProblems } from "./lesson-review-problems";

export type LessonWritingContext = Pick<
  WriteLessonDraftParams,
  | "activityTemplates"
  | "chapterLessons"
  | "chapterTitle"
  | "country"
  | "courseTitle"
  | "data"
  | "exams"
  | "language"
  | "level"
  | "material"
  | "practitioner"
  | "setup"
  | "sources"
  | "spec"
  | "shortAnswers"
  | "thematicMaps"
  | "usedSituations"
>;

type AiAnalytics = CheckLessonQualityParams["analytics"];

/** Advisory codes never block publication or start a fix. */
const ADVISORY_CODES = new Set<LessonCheckProblem["code"]>([
  "basis",
  "guessAnswer",
  "moneyFormat",
  "newTerms",
  "plannedVisual",
  "repeatedExample",
  "situationFallback",
  "repeatedQuestion",
  "repeatedVisual",
  "termOrder",
]);

/** Sent to the fix round once; a draft the fix leaves with them still publishes. */
const FIRST_DRAFT_CODES = new Set<LessonCheckProblem["code"]>([
  "codeNotation",
  "explore",
  "instruction",
  "longSentence",
]);

export type LessonGateProblem = {
  code?: LessonCheckProblem["code"];
  problem: string;
  screen: number | null;
  source: "code" | "review";
};

type LessonGateResult = {
  blocking: LessonGateProblem[];
  /** How the cold read and the blind solve went, when the lesson was reviewed. */
  coldRead: ColdReadStats | null;
  minor: LessonGateProblem[];
  reviewerRunId: string | null;
  screens: ConvertedScreen[];
};

export async function prepareLessonReview({
  allowActivityFallback = false,
  analytics,
  context,
  lesson,
  serviceTier,
  writerModel,
}: {
  allowActivityFallback?: boolean;
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  lesson: WrittenLesson;
  serviceTier?: ServiceTier;
  writerModel: string;
}) {
  const code = await runLessonQualityGate({ allowActivityFallback, context, lesson });

  return {
    code,
    reads: listColdReads({
      analytics,
      language: context.language,
      screens: code.screens,
      serviceTier,
    }),
    reviewer: {
      ...context,
      analytics,
      lesson: toReviewedLesson({ lesson, screens: code.screens }),
      serviceTier,
      writerModel,
    },
  };
}

export async function reviewLesson(input: CheckLessonQualityParams) {
  const { data, provenance } = await checkLessonQuality(input);
  return { problems: toReviewProblems(data.issues), runId: provenance.runId };
}

export type LessonReview = {
  code: LessonGateResult;
  reads: Parameters<typeof checkColdReads>[0];
  reviewer: Awaited<ReturnType<typeof reviewLesson>>;
};

export function finishLessonReview({
  code,
  reads,
  reviewer,
  fixed = false,
}: LessonReview & { fixed?: boolean }): LessonGateResult {
  const cold = checkColdReads(reads);

  return {
    ...code,
    blocking: [...code.blocking, ...reviewer.problems, ...(fixed ? [] : cold.problems)],
    coldRead: cold.stats,
    minor: [...code.minor, ...(fixed ? cold.problems : []), ...cold.giveaways],
    reviewerRunId: reviewer.runId,
  };
}

export async function runLessonQualityGate({
  allowActivityFallback = false,
  context,
  lesson,
}: {
  allowActivityFallback?: boolean;
  context: LessonWritingContext;
  lesson: WrittenLesson;
}): Promise<LessonGateResult> {
  const checked = checkWrittenLesson({
    allowActivityFallback,
    chapterLessons: context.chapterLessons,
    data: context.data,
    language: context.language,
    lesson,
    level: context.level,
    material: context.material,
    shortAnswers: context.shortAnswers,
    sources: context.sources,
    spec: context.spec,
  });

  const programProblems = await checkLessonPrograms(checked.screens);

  const codeProblems = [...checked.problems, ...programProblems].map((problem) => ({
    isMinor:
      ADVISORY_CODES.has(problem.code) ||
      (allowActivityFallback && FIRST_DRAFT_CODES.has(problem.code)),
    problem: {
      code: problem.code,
      problem: problem.problem,
      screen: problem.screen,
      source: "code" as const,
    },
  }));

  return {
    blocking: codeProblems.filter((entry) => !entry.isMinor).map((entry) => entry.problem),
    coldRead: null,
    minor: codeProblems.filter((entry) => entry.isMinor).map((entry) => entry.problem),
    reviewerRunId: null,
    screens: checked.screens,
  };
}
