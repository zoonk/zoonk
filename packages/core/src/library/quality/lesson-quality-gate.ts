import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import {
  type CheckLessonQualityParams,
  checkLessonQuality,
} from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { getOptionPictureRequests } from "../media/_utils/step-image-request";
import { type ConvertedScreen } from "../steps/written-screens";
import {
  type LessonCheckProblem,
  checkWrittenLesson,
  toReviewedLesson,
} from "./lesson-code-checks";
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
  | "lens"
  | "level"
  | "material"
  | "practitioner"
  | "readersKnow"
  | "sources"
  | "spec"
  | "shortAnswers"
  | "team"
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
  "repeatedQuestion",
  "repeatedVisual",
  "termOrder",
]);

export type LessonGateProblem = {
  code?: LessonCheckProblem["code"];
  problem: string;
  screen: number | null;
  source: "code" | "review";
};

type LessonGateResult = {
  blocking: LessonGateProblem[];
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
  fallbackScreens,
  analytics,
  context,
  lesson,
  practiceRead = [],
  review,
  serviceTier,
  writerModel,
}: {
  fallbackScreens?: readonly number[];
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  lesson: WrittenLesson;
  /** What a reader who saw one practice screen at a time couldn't answer (`readLessonPractice`). */
  practiceRead?: readonly LessonCheckProblem[];
  review: boolean | "practice";
  serviceTier?: ServiceTier;
  writerModel: string;
}): Promise<LessonGateResult> {
  const checked = checkWrittenLesson({
    chapterLessons: context.chapterLessons,
    country: context.country,
    data: context.data,
    fallbackScreens,
    language: context.language,
    lesson,
    level: context.level,
    material: context.material,
    shortAnswers: context.shortAnswers,
    sources: context.sources,
    spec: context.spec,
  });

  const programs = await checkLessonPrograms(checked.screens);
  const firstDraft = fallbackScreens === undefined;

  const codeProblems = [...checked.problems, ...programs.problems, ...practiceRead].map(
    (problem) => ({
      isMinor: ADVISORY_CODES.has(problem.code) || (!firstDraft && problem.code === "longSentence"),
      problem: {
        code: problem.code,
        problem: problem.problem,
        screen: problem.screen,
        source: "code" as const,
      },
    }),
  );

  const needsReview =
    review === true ||
    (review === "practice" &&
      (context.spec.screens.some(
        (screen, index, screens) =>
          screen.activityTemplate ||
          (screen.kind === "explanation" && screens[index - 1]?.kind === "application"),
      ) ||
        programs.screens.some(
          (screen) =>
            screen.ok &&
            (screen.kind === "activity" ||
              (screen.kind === "check" && getOptionPictureRequests(screen).length > 0)),
        )) &&
      (firstDraft || codeProblems.every((entry) => entry.isMinor)));

  const reviewer = needsReview
    ? await reviewLesson({
        analytics,
        context,
        lesson,
        screens: programs.screens,
        serviceTier,
        writerModel,
      })
    : null;

  return {
    blocking: [
      ...codeProblems.filter((entry) => !entry.isMinor).map((entry) => entry.problem),
      ...(reviewer?.problems ?? []),
    ],
    minor: codeProblems.filter((entry) => entry.isMinor).map((entry) => entry.problem),
    reviewerRunId: reviewer?.runId ?? null,
    screens: programs.screens,
  };
}
