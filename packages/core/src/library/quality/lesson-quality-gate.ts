import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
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
import { readLessonAsStudent } from "./student-reading";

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
  | "stage"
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
  /** On a school's lesson, what the reviewer answered for each part of the curriculum it owes. */
  verdicts?: PartVerdict[];
};

async function reviewLesson({
  analytics,
  context,
  earlier,
  firstDraft,
  lesson,
  screens,
  serviceTier,
  writerModel,
}: {
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  /**
   * A student of its age reads the first draft, and what they stumble on is fixed. The fixed one is
   * read by the reviewer alone, who knows the student too: each new student stumbles somewhere else.
   */
  firstDraft: boolean;
  earlier?: readonly LessonGateProblem[];
  lesson: WrittenLesson;
  screens: readonly ConvertedScreen[];
  serviceTier?: ServiceTier;
  writerModel: string;
}) {
  const { language, stage } = context;

  const [{ data, provenance }, stumbles] = await Promise.all([
    checkLessonQuality({
      ...context,
      analytics,
      earlier: earlier?.map(({ problem, screen }) => ({ problem, screen })),
      lesson: toReviewedLesson({ lesson, screens }),
      serviceTier,
      writerModel,
    }),
    stage && firstDraft ? readLessonAsStudent({ analytics, language, lesson, stage }) : [],
  ]);

  return {
    problems: [...toReviewProblems(data.issues), ...stumbles],
    runId: provenance.runId,
    verdicts: "verdicts" in data ? data.verdicts : undefined,
  };
}

export async function runLessonQualityGate({
  fallbackScreens,
  analytics,
  context,
  earlier,
  lesson,
  review,
  serviceTier,
  writerModel,
}: {
  fallbackScreens?: readonly number[];
  analytics?: AiAnalytics;
  context: LessonWritingContext;
  /** What the last review found, for a lesson fixed for it whose next review only confirms. */
  earlier?: readonly LessonGateProblem[];
  lesson: WrittenLesson;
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
    stage: context.stage,
  });

  const programProblems = await checkLessonPrograms(checked.screens);
  const firstDraft = fallbackScreens === undefined;

  const codeProblems = [...checked.problems, ...programProblems].map((problem) => ({
    isMinor: ADVISORY_CODES.has(problem.code) || (!firstDraft && problem.code === "longSentence"),
    problem: {
      code: problem.code,
      problem: problem.problem,
      screen: problem.screen,
      source: "code" as const,
    },
  }));

  // A class can't have a lesson change under it, so one for schools is reviewed before it's shown.
  const needsReview =
    review === true ||
    (review === "practice" &&
      Boolean(context.stage) &&
      codeProblems.every((entry) => entry.isMinor)) ||
    (review === "practice" &&
      (context.spec.screens.some(
        (screen, index, screens) =>
          screen.activityTemplate ||
          (screen.kind === "explanation" && screens[index - 1]?.kind === "application"),
      ) ||
        checked.screens.some(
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
        earlier,
        firstDraft,
        lesson,
        screens: checked.screens,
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
    screens: checked.screens,
    verdicts: reviewer?.verdicts,
  };
}
