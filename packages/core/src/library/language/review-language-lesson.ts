import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type FixLanguageLessonParams,
  type LanguageLessonContent,
  fixLanguageLesson,
} from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import { recordLessonQualityDecision } from "../quality/lesson-quality-decision";
import { toReviewProblems } from "../quality/lesson-review-problems";
import { listDigitTileScreens, listLanguageReviewScreens } from "./_utils/language-review-screens";
import {
  type LanguageLessonDraft,
  cleanWrittenLanguageLesson,
} from "./write-language-lesson-content";

type Analytics = Parameters<typeof checkLanguageLesson>[0]["analytics"];

/** `screen` indexes the screens learners see, or is null for the whole lesson. */
export type LessonProblem = FixLanguageLessonParams["problems"][number];

type EarlierReview = NonNullable<Parameters<typeof checkLanguageLesson>[0]["earlierReview"]>;

type ReviewContext = {
  analytics?: Analytics;
  draft: LanguageLessonDraft;
  serviceTier?: ServiceTier;
};

export type LanguageLessonFix =
  | { status: "unchanged" }
  | { status: "unfixed" }
  | { draft: LanguageLessonDraft; status: "fixed" };

function listScreens({
  inputs,
  lesson,
}: {
  inputs: LanguageLessonDraft["inputs"];
  lesson: LanguageLessonContent;
}) {
  return listLanguageReviewScreens({
    content: lesson,
    learnerLanguage: inputs.learnerLanguage,
    targetLanguage: inputs.targetLanguage,
  });
}

function findDigitTiles({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  return listDigitTileScreens({
    content: lesson,
    learnerLanguage: inputs.learnerLanguage,
    targetLanguage: inputs.targetLanguage,
  }).map(({ screen, sentence }) => ({
    problem: `"${sentence}" or its translation writes a number in digits, which look the same in both languages, so the learner picks that tile by sight. Fix: write the number in words in both.`,
    screen,
    source: "check",
  }));
}

/** Internal workflow bridge: the errors in a written lesson, before anyone sees it. */
export async function reviewLanguageLessonDraft(
  context: ReviewContext & { earlierReview?: EarlierReview; lessonId?: string },
): Promise<LessonProblem[]> {
  const { draft } = context;

  const { data, provenance } = await checkLanguageLesson({
    ...draft.inputs.writerInput,
    analytics: context.analytics,
    earlierReview: context.earlierReview,
    screens: listScreens(draft),
    serviceTier: context.serviceTier,
    writerModel: draft.provenance.model,
  });

  const problems = [...findDigitTiles(draft), ...toReviewProblems(data.issues)];

  if (context.lessonId) {
    await recordLessonQualityDecision({
      blocking: problems.map((problem) => ({
        ...problem,
        source: problem.source === "check" ? "code" : "review",
      })),
      lessonId: context.lessonId,
      phase: "firstReview",
      reviewerRunId: provenance.runId,
      writerRunId: draft.provenance.runId,
    });
  }

  return problems;
}

/**
 * Internal workflow bridge: the lesson's writer fixes what `problems` name. It may leave the lesson
 * unchanged when it finds them wrong; its answer is final.
 */
export async function fixLanguageLessonDraft({
  problems,
  speed,
  ...context
}: ReviewContext & { problems: LessonProblem[]; speed?: ServedSpeed }): Promise<LanguageLessonFix> {
  const { draft } = context;

  const { data, provenance } = await fixLanguageLesson({
    ...draft.inputs.writerInput,
    analytics: context.analytics,
    lesson: draft.lesson,
    model: draft.provenance.model,
    problems,
    screens: listScreens(draft),
    serviceTier: context.serviceTier,
    speed,
  });

  const lesson = cleanWrittenLanguageLesson({ content: data, inputs: draft.inputs });

  if (!lesson) {
    return { status: "unfixed" };
  }

  return isDeepStrictEqual(lesson, draft.lesson)
    ? { status: "unchanged" }
    : { draft: { ...draft, lesson, provenance }, status: "fixed" };
}

/**
 * Internal workflow bridge: what still blocks the fixed lesson. The fix's review sees the earlier
 * findings and judges only the screens the fix changed: a screen it left as it was already passed
 * review, or the writer weighed its finding and kept it. Two reviews of one respelling often
 * disagree, so judging it again could only undo the fix. A lesson-wide finding always blocks. A
 * digit in a tile sentence only makes the exercise easier, so its automatic check asks the writer
 * once and never holds a lesson back.
 */
export async function reviewLanguageLessonFix({
  fixed,
  problems: earlier,
  ...context
}: ReviewContext & { fixed: LanguageLessonDraft; problems: LessonProblem[] }): Promise<
  LessonProblem[]
> {
  const before = listScreens(context.draft);
  const after = listScreens(fixed);

  const changedScreens = after.flatMap((screen, index) =>
    isDeepStrictEqual(before[index], screen) ? [] : [index],
  );

  const problems = await reviewLanguageLessonDraft({
    ...context,
    draft: fixed,
    earlierReview: { changedScreens, problems: earlier },
  });

  return problems.filter(
    ({ screen, source }) =>
      source !== "check" && (screen === null || changedScreens.includes(screen)),
  );
}

/** Internal workflow bridge: keeps a lesson its fix couldn't clear from learners, for a redraft. */
export async function holdBackLanguageLessonDraft({
  draft,
  lessonId,
  problems,
  workflowRunId,
}: {
  draft: LanguageLessonDraft;
  lessonId: string;
  problems: LessonProblem[];
  workflowRunId: string;
}): Promise<void> {
  await holdBackLessonDraft({
    lessonId,
    model: draft.provenance.model,
    problems: problems.map(({ problem, screen }) => ({ problem, screen })),
    workflowRunId,
  });
}
