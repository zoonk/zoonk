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
import {
  listDigitTileScreens,
  listEchoedReplyScreens,
  listLanguageReviewScreens,
} from "./_utils/language-review-screens";
import { listLessonScriptProblems } from "./_utils/lesson-script";
import {
  type LanguageLessonDraft,
  cleanWrittenLanguageLesson,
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

function findEchoedReplies({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  return listEchoedReplyScreens({
    content: lesson,
    learnerLanguage: inputs.learnerLanguage,
    targetLanguage: inputs.targetLanguage,
  }).map(({ reply, screen, word }) => ({
    problem: `The best reply "${reply}" is the only one that repeats "${word}" from the last line, so the learner picks it by sight without understanding any reply. Fix: rewrite the other replies as near misses on the same subject that say "${word}" too.`,
    screen,
    source: "check",
  }));
}

function findScriptProblems({ inputs, lesson }: LanguageLessonDraft): LessonProblem[] {
  return listLessonScriptProblems({ content: lesson, targetLanguage: inputs.targetLanguage }).map(
    (problem) => ({ problem, screen: null, source: "check" }),
  );
}

/** Internal workflow bridge: the errors in a written lesson, before anyone sees it. */
export async function reviewLanguageLessonDraft(
  context: ReviewContext & { lessonId?: string },
): Promise<LessonProblem[]> {
  const { draft } = context;

  const { data, provenance } = await checkLanguageLesson({
    ...draft.inputs.writerInput,
    analytics: context.analytics,
    screens: listScreens(draft),
    serviceTier: context.serviceTier,
    writerModel: draft.provenance.model,
  });

  const problems = [
    ...findDigitTiles(draft),
    ...findEchoedReplies(draft),
    ...findScriptProblems(draft),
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
 * A recap that still quotes a sentence the fix replaced tells the learner they practiced something
 * the lesson no longer has.
 */
function quotesReplacedSentence({
  after,
  before,
}: {
  after: LanguageLessonContent;
  before: LanguageLessonContent;
}): boolean {
  const kept = after.sentences.flatMap(({ sentence, translation }) => [sentence, translation]);

  const replaced = before.sentences
    .flatMap(({ sentence, translation }) => [sentence, translation])
    .filter((text) => text && !kept.some((current) => current.includes(text)));

  return after.summary.some((line) => replaced.some((text) => line.includes(text)));
}

/**
 * Internal workflow bridge: the lesson's writer fixes what `problems` name. It may leave the lesson
 * unchanged when it finds them wrong; its answer is final. A fix code can't use, one whose recap
 * quotes a sentence it replaced, or one still writing outside its language's stored script, is
 * `unfixed`.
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

  if (
    !lesson ||
    quotesReplacedSentence({ after: lesson, before: draft.lesson }) ||
    findScriptProblems({ ...draft, lesson }).length > 0
  ) {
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
