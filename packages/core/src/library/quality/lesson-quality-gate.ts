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
import { type ColdReadStats, checkColdReads } from "./lesson-cold-read-check";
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
const FIRST_DRAFT_CODES = new Set<LessonCheckProblem["code"]>(["explore", "longSentence"]);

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

async function reviewLesson({
  analytics,
  context,
  lesson,
  screens,
  serviceTier,
  writerModel,
}: {
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  lesson: WrittenLesson;
  screens: readonly ConvertedScreen[];
  serviceTier?: ServiceTier;
  writerModel: string;
}) {
  const { data, provenance } = await checkLessonQuality({
    ...context,
    analytics,
    lesson: toReviewedLesson({ lesson, screens }),
    serviceTier,
    writerModel,
  });

  return { problems: toReviewProblems(data.issues), runId: provenance.runId };
}

export async function runLessonQualityGate({
  allowActivityFallback = false,
  analytics,
  context,
  lesson,
  review,
  serviceTier,
  writerModel,
}: {
  allowActivityFallback?: boolean;
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  lesson: WrittenLesson;
  review: boolean;
  serviceTier?: ServiceTier;
  writerModel: string;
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

  const [reviewer, coldRead] = review
    ? await Promise.all([
        reviewLesson({
          analytics,
          context,
          lesson,
          screens: checked.screens,
          serviceTier,
          writerModel,
        }),
        checkColdReads({
          analytics,
          language: context.language,
          screens: checked.screens,
          serviceTier,
        }),
      ])
    : [null, null];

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

  // A cold read sends a screen to the fix round once; a fixed draft it still trips publishes.
  const coldProblems = coldRead?.problems ?? [];

  return {
    blocking: [
      ...codeProblems.filter((entry) => !entry.isMinor).map((entry) => entry.problem),
      ...(reviewer?.problems ?? []),
      ...(allowActivityFallback ? [] : coldProblems),
    ],
    coldRead: coldRead?.stats ?? null,
    minor: [
      ...codeProblems.filter((entry) => entry.isMinor).map((entry) => entry.problem),
      ...(allowActivityFallback ? coldProblems : []),
      ...(coldRead?.giveaways ?? []),
    ],
    reviewerRunId: reviewer?.runId ?? null,
    screens: checked.screens,
  };
}
