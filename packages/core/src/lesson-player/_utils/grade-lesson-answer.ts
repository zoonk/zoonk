import "server-only";
import { type TypedAnswerCorrection } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { matchTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { safeAsync } from "@zoonk/utils/error";
import { isWrittenInLatin } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { gradeChallengePath } from "../../library/challenges/challenge-run";
import { matchSpokenAnswer } from "../../library/language/spoken-answer-match";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { writeReplyTiles } from "../../player/contracts/sent-reply";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer, gradeStepAnswer } from "../grade-step-answer";
import { type PlayableLanguageStep, type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED } from "./check-results";

export type LessonAnswerVerdict = Pick<GradedStepAnswer, "expected"> & {
  answerText: string | null;
  /** False means not checked, never an incorrect verdict; show the sample answer. */
  checked: boolean;
  correctAnswer: string | null;
  /** A language course's typed answer: each form mistake, named so it isn't read as a missing idea. */
  corrections: TypedAnswerCorrection[];
  feedback: string | null;
  isCorrect: boolean;
  keyPoints: { met: boolean; text: string }[] | null;
  score: number | null;
  /** A right answer with a typo: the right spelling, shown so the slip isn't counted as a mistake. */
  spelling: string | null;
};

type LessonLanguage = { language: string; targetLanguage: string | null };

type OpenAnswerGrade = {
  savedIsCorrect?: boolean;
  answer: LessonStepAnswer;
  lesson: LessonLanguage;
  /** What the learner sent on the conversation's earlier turns, keyed by the reply each writes. */
  sentReplies?: ReadonlyMap<string, string>;
  step: PlayableLibraryStep;
  /** Disable once the daily per-screen model-grading cap is reached. */
  useModel: boolean;
  userId: string;
};

function withContext(context: string | undefined, question: string): string {
  return context ? `${context}\n\n${question}` : question;
}

type TypedContent = Extract<PlayableLibraryStep, { kind: "typedAnswer" }>["content"];

/** Unrecognized paraphrases remain unchecked rather than wrong when no model grades them. */
function gradeTypedByCode({
  answer,
  content,
  lesson,
}: {
  answer: string;
  content: TypedContent;
  lesson: LessonLanguage;
}): LessonAnswerVerdict {
  const match = matchTypedAnswer({
    acceptedAnswers: content.acceptedAnswers ?? [],
    answer,
    language: lesson.targetLanguage ?? undefined,
  });

  const isTypo = match.kind === "typo";
  const isClose = isTypo || match.kind === "rounded";
  const isCorrect = match.kind === "exact" || (isClose && !lesson.targetLanguage);

  return {
    answerText: answer,
    checked: isCorrect,
    correctAnswer: isCorrect ? null : content.sampleAnswer,
    corrections: [],
    expected: null,
    feedback: null,
    isCorrect,
    keyPoints: null,
    score: isCorrect ? 1 : null,
    spelling: isCorrect && isTypo ? match.acceptedAnswer : null,
  };
}

async function gradeTypedStep({
  answer,
  lesson,
  step,
  useModel,
  userId,
}: OpenAnswerGrade): Promise<LessonAnswerVerdict | null> {
  if (step.kind !== "typedAnswer" || answer.kind !== "typedAnswer") {
    return null;
  }

  const { content } = step;

  if (!useModel) {
    return gradeTypedByCode({ answer: answer.text, content, lesson });
  }

  const { gradeTypedAnswer } = await import("@zoonk/ai/tasks/grading/grade-typed-answer");

  const { data } = await gradeTypedAnswer({
    acceptedAnswers: content.acceptedAnswers,
    analytics: { contentScope: "personal", distinctId: userId },
    answer: answer.text,
    keyPoints: content.keyPoints,
    language: lesson.language,
    practicedLanguage: lesson.targetLanguage,
    question: withContext(content.context, content.question),
    sampleAnswer: content.sampleAnswer,
  });

  return {
    answerText: answer.text,
    checked: true,
    correctAnswer: data.isCorrect ? null : content.sampleAnswer,
    corrections: data.corrections,
    expected: null,
    feedback: data.feedback,
    isCorrect: data.isCorrect,
    keyPoints: data.keyPoints,
    score: data.score,
    spelling: data.isCorrect ? data.spelling : null,
  };
}

/** Serbian typed in Latin letters is checked against its Cyrillic sentence written in Latin. */
function inScriptTyped({
  language,
  text,
  typed,
}: {
  language: string;
  text: string;
  typed: string;
}) {
  return isWrittenInLatin(typed) ? inReadingScript({ language, script: "Latn", text }) : text;
}

/** Typed speech fallback uses the same word-by-word code as recording grading; no model runs. */
function gradeSpokenFallback({ answer, step }: OpenAnswerGrade): LessonAnswerVerdict | null {
  if (step.kind !== "spokenAnswer" || answer.kind !== "spokenAnswer") {
    return null;
  }

  const { content } = step;

  const match = matchSpokenAnswer({
    expected: inScriptTyped({
      language: content.language,
      text: content.targetText,
      typed: answer.text,
    }),
    heard: answer.text,
    language: content.language,
  });

  return {
    answerText: answer.text,
    checked: true,
    correctAnswer: match.isCorrect ? null : content.targetText,
    corrections: match.isCorrect ? [] : [{ right: content.targetText, wrong: answer.text }],
    expected: null,
    feedback: null,
    isCorrect: match.isCorrect,
    keyPoints: null,
    score: match.score,
    spelling: null,
  };
}

type CodeGrade = Pick<OpenAnswerGrade, "answer" | "lesson" | "savedIsCorrect" | "step">;

function getChallengeScore({ answer, step }: CodeGrade): number | null {
  if (step.kind !== "challenge" || answer.kind !== "challenge") {
    return null;
  }

  return gradeChallengePath(step.content, answer.choiceIds)?.score ?? null;
}

type ReplyAnswer = Extract<LessonStepAnswer, { kind: "reply" }>;

type ReplyStep = PlayableLanguageStep & { kind: "reply" };

function isReplyStep(step: PlayableLibraryStep): step is ReplyStep {
  return step.kind === "reply" && "exercise" in step;
}

/** At least one tile, each word one of the turn's tiles, each tile used once: any other reply didn't come from the screen. */
function isBuiltFromTiles({ answer, step }: { answer: ReplyAnswer; step: ReplyStep }): boolean {
  if (answer.arrangedWords.length === 0) {
    return false;
  }

  const left = step.exercise.wordBankOptions.map((option) => option.word);

  for (const word of answer.arrangedWords) {
    const index = left.indexOf(word);

    if (index === -1) {
      return false;
    }

    left.splice(index, 1);
  }

  return true;
}

function gradeByCode(input: CodeGrade): LessonAnswerVerdict | null {
  const graded = gradeStepAnswer({
    answer: input.answer,
    language: input.lesson.language,
    savedIsCorrect: input.savedIsCorrect,
    step: input.step,
  });

  return graded
    ? {
        ...graded,
        checked: true,
        corrections: [],
        keyPoints: null,
        score: graded.score ?? getChallengeScore(input),
        spelling: null,
      }
    : null;
}

/**
 * A conversation reply no listed answer matches, built from its own tiles: a model judges whether
 * it still says what the cue asks, naturally, where the learner sent it.
 */
export function isUnlistedReply({
  answer,
  lesson,
  step,
  ...known
}: Pick<CodeGrade, "answer" | "lesson" | "step"> & { graded?: LessonAnswerVerdict | null }) {
  const graded = known.graded === undefined ? gradeByCode({ answer, lesson, step }) : known.graded;

  return (
    isReplyStep(step) &&
    answer.kind === "reply" &&
    graded !== null &&
    !graded.isCorrect &&
    isBuiltFromTiles({ answer, step })
  );
}

/** A written answer, or a reply no listed answer matches: a model grades it when the cap allows. */
export function asksModel(input: Pick<CodeGrade, "answer" | "lesson" | "step">): boolean {
  return input.answer.kind === "typedAnswer"
    ? input.step.kind === "typedAnswer"
    : isUnlistedReply(input);
}

async function judgeReply({
  answer,
  lesson,
  sentReplies,
  step,
  userId,
}: {
  answer: ReplyAnswer;
  lesson: LessonLanguage & { targetLanguage: string };
  sentReplies?: ReadonlyMap<string, string>;
  step: ReplyStep;
  userId: string;
}): Promise<boolean | null> {
  const { exercise } = step;
  const { cue, partner, thread } = parseStepContent("reply", exercise.content);
  const { gradeReply } = await import("@zoonk/ai/tasks/grading/grade-reply");

  const { data, error } = await safeAsync(() =>
    gradeReply({
      analytics: { contentScope: "personal", distinctId: userId },
      conversation: thread.map((line) =>
        line.speaker === "them"
          ? { speaker: "partner", text: line.text }
          : { speaker: "learner", text: sentReplies?.get(line.text) ?? line.text },
      ),
      cue,
      exampleReply: exercise.sentence?.sentence ?? "",
      learnerLanguage: lesson.language,
      partner,
      reply: writeReplyTiles({
        arrangedWords: answer.arrangedWords,
        exercise: withTileWords({ exercise, lesson }),
      }),
      targetLanguage: lesson.targetLanguage,
    }),
  );

  if (error) {
    logWarning("Couldn't judge a conversation reply no listed answer matches.", error);
    return null;
  }

  return data.isCorrect;
}

/**
 * Its saved verdict stands on a replay, so the judge runs once per answer. Without a judge (over the
 * cap, or it fails), the reply is left unchecked, never wrong.
 */
async function gradeReplyStep(input: OpenAnswerGrade): Promise<LessonAnswerVerdict | null> {
  const graded = gradeByCode(input);
  const { answer, lesson, savedIsCorrect, step } = input;

  if (
    !graded ||
    !isReplyStep(step) ||
    answer.kind !== "reply" ||
    !isUnlistedReply({ ...input, graded })
  ) {
    return graded;
  }

  if (savedIsCorrect !== undefined) {
    return { ...graded, isCorrect: savedIsCorrect };
  }

  const { targetLanguage } = lesson;

  const isCorrect =
    input.useModel && targetLanguage
      ? await judgeReply({ ...input, answer, lesson: { ...lesson, targetLanguage }, step })
      : null;

  if (isCorrect === null) {
    return { ...NOT_CHECKED, answerText: graded.answerText, correctAnswer: graded.correctAnswer };
  }

  return { ...graded, isCorrect };
}

/** Returns null when the answer does not fit the screen; typed answers and replies may call a model. */
export async function gradeLessonAnswer(
  input: OpenAnswerGrade,
): Promise<LessonAnswerVerdict | null> {
  if (input.step.kind === "typedAnswer") {
    return gradeTypedStep(input);
  }

  if (input.step.kind === "spokenAnswer" && input.answer.kind === "spokenAnswer") {
    return gradeSpokenFallback(input);
  }

  return input.step.kind === "reply" ? gradeReplyStep(input) : gradeByCode(input);
}
