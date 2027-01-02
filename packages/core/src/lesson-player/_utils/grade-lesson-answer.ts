import "server-only";
import { type GradeReplyInput } from "@zoonk/ai/tasks/grading/grade-reply";
import { type TypedAnswerCorrection } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { matchSpokenAnswer, saysEveryWord } from "../../library/language/spoken-answer-match";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import {
  normalizeArrangeWord,
  segmentArrangeWords,
} from "../../player/contracts/arrange-words-answers";
import { type SerializedStep, withTileWords } from "../../player/contracts/prepare-lesson-data";
import { writeReplyTiles } from "../../player/contracts/sent-reply";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer, gradeStepAnswer } from "../grade-step-answer";
import { type PlayableLibraryStep } from "../playable-lesson";
import { toAnsweredStep } from "./answered-step";
import { NOT_CHECKED } from "./check-results";
import { gradeTypedStep } from "./grade-typed-step";

export type LessonAnswerVerdict = Pick<GradedStepAnswer, "expected" | "readings"> & {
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

export type LessonLanguage = { language: string; targetLanguage: string | null };

export type OpenAnswerGrade = {
  savedIsCorrect?: boolean;
  answer: LessonStepAnswer;
  lesson: LessonLanguage;
  /**
   * Nobody judges a built line no listed answer matches, so the list decides, as at a school: a teacher
   * isn't asked to read every wrong order, and a student hears "Not quite" and tries again. A conversation
   * reply has no list, so its own sentences in any order are one.
   */
  listDecides?: boolean;
  /** What the learner sent on the conversation's earlier turns, keyed by the reply each writes. */
  sentReplies?: ReadonlyMap<string, string>;
  /** A school keeps the answer, so its words go nowhere else: not even with a grade everyone shares. */
  staysPrivate?: boolean;
  step: PlayableLibraryStep;
  /** Disable once the daily per-screen model-grading cap is reached. */
  useModel: boolean;
  /** Whom a model call is counted for. Someone whose organization keeps their record may have no account to name. */
  userId?: string;
};

/** Typed speech fallback uses the same word-by-word code as recording grading; no model runs. */
function gradeSpokenFallback({ answer, step }: OpenAnswerGrade): LessonAnswerVerdict | null {
  if (step.kind !== "spokenAnswer" || answer.kind !== "spokenAnswer") {
    return null;
  }

  const { content } = step;

  const match = matchSpokenAnswer({
    expected: content.targetText,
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
    score: !match.isCorrect && saysEveryWord(match) ? 0 : match.score,
    spelling: null,
  };
}

type CodeGrade = Pick<OpenAnswerGrade, "answer" | "lesson" | "savedIsCorrect" | "step">;

export type BuiltAnswer = Extract<LessonStepAnswer, { kind: "listening" | "reading" | "reply" }>;

export function isBuiltAnswer(answer: LessonStepAnswer): answer is BuiltAnswer {
  return answer.kind === "listening" || answer.kind === "reading" || answer.kind === "reply";
}

type Built = { answer: BuiltAnswer; exercise: SerializedStep };

const toKeys = (words: readonly string[]) => words.map((word) => normalizeArrangeWord(word));

/** At least one tile, each word one of the screen's, each tile used once: any other answer didn't come from it. */
function isBuiltFromTiles({ answer, exercise }: Built): boolean {
  if (answer.arrangedWords.length === 0) {
    return false;
  }

  const left = exercise.wordBankOptions.map((option) => option.word);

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
        checked: graded.checked ?? true,
        corrections: [],
        keyPoints: null,
        score: graded.score ?? null,
        spelling: null,
      }
    : null;
}

/**
 * A line built from its screen's own tiles that no listed answer matches. It can still be right: a
 * conversation reply has no list, and any other line's never has every order people say.
 */
function readUnlistedLine({
  answer,
  lesson,
  step: asked,
}: Pick<CodeGrade, "answer" | "lesson" | "step">): Built | null {
  const step = toAnsweredStep({ answer, step: asked });

  if (!isBuiltAnswer(answer) || !("exercise" in step) || step.kind !== answer.kind) {
    return null;
  }

  const { exercise } = step;

  if (!isBuiltFromTiles({ answer, exercise })) {
    return null;
  }

  return gradeByCode({ answer, lesson, step })?.isCorrect === false ? { answer, exercise } : null;
}

/** A written answer, or a built line no listed answer matches: a model grades it when the cap allows. */
export function asksModel(input: Pick<CodeGrade, "answer" | "lesson" | "step">): boolean {
  return input.answer.kind === "typedAnswer"
    ? input.step.kind === "typedAnswer"
    : readUnlistedLine(input) !== null;
}

/** What the tiles had to say, and where. */
function toLineAsked({
  built: { answer, exercise },
  lesson,
  sentReplies,
}: {
  built: Built;
  lesson: LessonLanguage & { targetLanguage: string };
  sentReplies?: ReadonlyMap<string, string>;
}): Pick<GradeReplyInput, "conversation" | "cue" | "exampleReply" | "partner" | "targetLanguage"> {
  const { sentence = "", translation = "" } = exercise.sentence ?? {};

  if (answer.kind === "listening") {
    return { cue: sentence, exampleReply: translation, targetLanguage: lesson.language };
  }

  const { targetLanguage } = lesson;

  if (answer.kind === "reading") {
    return { cue: translation, exampleReply: sentence, targetLanguage };
  }

  const { cue, partner, thread } = parseStepContent("reply", exercise.content);

  return {
    conversation: thread.map((line) =>
      line.speaker === "them"
        ? { speaker: "partner", text: line.text }
        : { speaker: "learner", text: sentReplies?.get(line.text) ?? line.text },
    ),
    cue,
    exampleReply: sentence,
    partner,
    targetLanguage,
  };
}

/** Whether these words are all of these sentences, in some order. Two can begin alike: "No. No quiero". */
function areAllSaid(said: readonly string[], sentences: readonly (readonly string[])[]): boolean {
  return sentences.length === 0
    ? said.length === 0
    : sentences.some(
        (words, index) =>
          words.every((word, at) => said[at] === word) &&
          areAllSaid(said.slice(words.length), sentences.toSpliced(index, 1)),
      );
}

/** "¿Cómo estás? Soy Ana" for "Soy Ana. ¿Cómo estás?": the same things said, in another order. */
function saysEverySentence({ answer, exercise }: Built): boolean {
  const text = exercise.sentence?.sentence ?? "";

  const sentences = [...new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)]
    .map(({ segment }) => toKeys(segmentArrangeWords({ kind: "reply", text: segment })))
    .filter((words) => words.length > 0);

  return areAllSaid(toKeys(answer.arrangedWords), sentences);
}

async function judgeLine({
  built,
  lesson,
  sentReplies,
  userId,
}: {
  built: Built;
  lesson: LessonLanguage & { targetLanguage: string };
  sentReplies?: ReadonlyMap<string, string>;
  userId?: string;
}): Promise<boolean | null> {
  const { answer, exercise } = built;
  const { gradeReply } = await import("@zoonk/ai/tasks/grading/grade-reply");

  const { data, error } = await safeAsync(() =>
    gradeReply({
      ...toLineAsked({ built, lesson, sentReplies }),
      analytics: { contentScope: "personal", distinctId: userId },
      learnerLanguage: lesson.language,
      reply: writeReplyTiles({
        arrangedWords: answer.arrangedWords,
        exercise: withTileWords({ exercise, lesson }),
      }),
    }),
  );

  if (error) {
    logWarning("Couldn't judge a built line no listed answer matches.", withoutPayload(error));
    return null;
  }

  return data.isCorrect;
}

/**
 * Its saved verdict stands on a replay, so the judge runs once per answer. Without a judge (over the
 * cap, or it fails), the line is left unchecked, never wrong, unless its list decides.
 */
async function gradeBuiltStep(input: OpenAnswerGrade): Promise<LessonAnswerVerdict | null> {
  const graded = gradeByCode(input);
  const built = readUnlistedLine(input);

  if (!graded || !built) {
    return graded;
  }

  const { lesson, savedIsCorrect } = input;

  if (savedIsCorrect !== undefined) {
    return { ...graded, isCorrect: savedIsCorrect };
  }

  if (input.listDecides) {
    return built.answer.kind === "reply" && saysEverySentence(built)
      ? { ...graded, isCorrect: true }
      : graded;
  }

  const { targetLanguage } = lesson;

  const isCorrect =
    input.useModel && targetLanguage
      ? await judgeLine({ ...input, built, lesson: { ...lesson, targetLanguage } })
      : null;

  if (isCorrect === null) {
    return { ...NOT_CHECKED, answerText: graded.answerText, correctAnswer: graded.correctAnswer };
  }

  return { ...graded, isCorrect };
}

/** Returns null when the answer does not fit the screen; typed answers and built lines may call a model. */
export async function gradeLessonAnswer(
  input: OpenAnswerGrade,
): Promise<LessonAnswerVerdict | null> {
  if (input.step.kind === "typedAnswer") {
    return gradeTypedStep(input);
  }

  return gradeSpokenFallback(input) ?? gradeBuiltStep(input);
}
