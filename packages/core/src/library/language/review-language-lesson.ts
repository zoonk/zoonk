import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type FixLanguageLessonParams,
  fixLanguageLesson,
} from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import { recordLessonQualityDecision } from "../quality/lesson-quality-decision";
import { toReviewProblems } from "../quality/lesson-review-problems";
import { listChatProblems } from "./_utils/language-lesson-activities";
import { listDigitTileScreens, listLanguageReviewScreens } from "./_utils/language-review-screens";
import {
  listBareSignProblems,
  listFirstLessonProblems,
  listLearnerNameProblems,
  listNameProblems,
  listRomanizationProblems,
  listStartsOverProblems,
  listUnseenQuestionProblems,
  listUnshownLines,
  listUnusedWordProblems,
} from "./_utils/lesson-footing";
import {
  listHardToSayProblems,
  listLongCueProblems,
  listLongLineProblems,
  listLongMeaningProblems,
  listTheirLongLineProblems,
} from "./_utils/lesson-lengths";
import { listKanjiProblems, listLessonScriptProblems } from "./_utils/lesson-script";
import { listRepeatedTurnProblems } from "./_utils/repeated-turns";
import { listBrokenSceneProblems } from "./_utils/scene-talk";
import { listRespelledLines } from "./_utils/tile-romanizations";
import { listTaughtAgainProblems, listWordingProblems } from "./_utils/wording-problems";
import {
  type LanguageLessonDraft,
  cleanWrittenLanguageLesson,
  readLessonPlace,
} from "./write-language-lesson-content";

type Analytics = Parameters<typeof checkLanguageLesson>[0]["analytics"];

/** `screen` indexes the screens learners see, or is null for the whole lesson. */
export type LessonProblem = FixLanguageLessonParams["problems"][number];

type ReviewContext = {
  analytics?: Analytics;
  draft: LanguageLessonDraft;
  serviceTier?: ServiceTier;
};

export type LanguageLessonFix =
  | { status: "unchanged" }
  | { status: "unfixed" }
  | { draft: LanguageLessonDraft; status: "fixed" };

function toPlaced({ inputs, lesson }: Pick<LanguageLessonDraft, "inputs" | "lesson">) {
  return { content: lesson, place: readLessonPlace(inputs) };
}

/** The lesson's own description, which replaced the one its outline had before it was written. */
function toLessonInputs({ inputs, lesson }: LanguageLessonDraft) {
  return { ...inputs.writerInput, lessonDescription: lesson.description };
}

function findDigitTiles(draft: LanguageLessonDraft): LessonProblem[] {
  return listDigitTileScreens(toPlaced(draft)).map(({ screen, sentence }) => ({
    problem: `"${sentence}" or its translation writes a number in digits, which look the same in both languages, so the learner picks that tile by sight. Fix: write the number in words in both.`,
    screen,
    source: "check",
  }));
}

function findScriptProblems({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  return listLessonScriptProblems({ content: lesson, targetLanguage: inputs.targetLanguage }).map(
    (problem) => ({ problem, screen: null, source: "check" }),
  );
}

/**
 * A beginner is never shown a line they can't read, asked for a word nobody showed them or called
 * by somebody else's name.
 */
function findFootingProblems({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  const params = { content: lesson, inputs: readLessonPlace(inputs) };

  return [
    ...listFirstLessonProblems(params),
    ...listLearnerNameProblems(params),
    ...listRomanizationProblems(params),
    ...listUnusedWordProblems(params),
  ].map((problem) => ({ problem, screen: null, source: "check" }));
}

/** What a fix has to have settled: a lesson that still has one is never published. */
function findBlockingProblems(draft: LanguageLessonDraft): LessonProblem[] {
  return [...findScriptProblems(draft), ...findFootingProblems(draft)];
}

/** Worth asking the writer for once, and never a reason to hold a lesson back. */
function findShapeProblems({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  return [
    ...listBareSignProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listKanjiProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listRespelledLines(lesson).map(
      ({ line, romanization }) =>
        `The romanization of “${line}” is “${romanization}”, a respelling. Fix: write its standard romanization, as the chapter's other lines have it.`,
    ),
    ...listNameProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listUnseenQuestionProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listWordingProblems({ content: lesson, place: readLessonPlace(inputs) }),
    ...listTaughtAgainProblems({ content: lesson, place: readLessonPlace(inputs) }),
    ...listLongCueProblems(lesson),
    ...listLongLineProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listHardToSayProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listLongMeaningProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listTheirLongLineProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listRepeatedTurnProblems(lesson),
    ...listStartsOverProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listBrokenSceneProblems({ content: lesson, inputs: readLessonPlace(inputs) }),
    ...listChatProblems({ content: lesson, targetLanguage: inputs.targetLanguage }),
  ].map((problem) => ({ problem, screen: null, source: "check" }));
}

/** Internal workflow bridge: the errors in a written lesson, before anyone sees it. */
export async function reviewLanguageLessonDraft(
  context: ReviewContext & { lessonId?: string },
): Promise<LessonProblem[]> {
  const { draft } = context;

  const { data, provenance } = await checkLanguageLesson({
    ...toLessonInputs(draft),
    analytics: context.analytics,
    screens: listLanguageReviewScreens(toPlaced(draft)),
    serviceTier: context.serviceTier,
    unshownLines: listUnshownLines({
      content: draft.lesson,
      inputs: readLessonPlace(draft.inputs),
    }),
    writerModel: draft.provenance.model,
  });

  const problems = [
    ...findDigitTiles(draft),
    ...findBlockingProblems(draft),
    ...findShapeProblems(draft),
    ...toReviewProblems(data.issues),
  ];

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
 * unchanged when it finds them wrong; its answer is final. A fix code can't use, or one that still
 * has what no lesson is published with, is `unfixed`.
 */
export async function fixLanguageLessonDraft({
  problems,
  speed,
  ...context
}: ReviewContext & { problems: LessonProblem[]; speed?: ServedSpeed }): Promise<LanguageLessonFix> {
  const { draft } = context;

  const { data, provenance } = await fixLanguageLesson({
    ...toLessonInputs(draft),
    analytics: context.analytics,
    lesson: draft.lesson,
    model: draft.provenance.model,
    problems,
    screens: listLanguageReviewScreens(toPlaced(draft)),
    serviceTier: context.serviceTier,
    speed,
  });

  const lesson = cleanWrittenLanguageLesson({ content: data, inputs: draft.inputs });

  if (!lesson || findBlockingProblems({ ...draft, lesson }).length > 0) {
    return { status: "unfixed" };
  }

  return isDeepStrictEqual(lesson, draft.lesson)
    ? { status: "unchanged" }
    : { draft: { ...draft, lesson, provenance }, status: "fixed" };
}

/** Internal workflow bridge: holds back a lesson whose fix came back unusable, for a redraft. */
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
