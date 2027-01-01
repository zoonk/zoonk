import "server-only";
import { type TypedAnswerGrade } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { matchPracticedAnswer } from "@zoonk/ai/tasks/grading/practiced-answer-match";
import { matchTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { db } from "@zoonk/db";
import { isLineToWrite } from "../../language/words/line-recall";
import {
  type TypedGrading,
  findSharedGrade,
  gradeForEveryone,
  gradeForOne,
} from "../../learner/_utils/shared-grades";
import { type PlayableLibraryStep } from "../playable-lesson";
import {
  type LessonAnswerVerdict,
  type LessonLanguage,
  type OpenAnswerGrade,
} from "./grade-lesson-answer";

function withContext(context: string | undefined, question: string): string {
  return context ? `${context}\n\n${question}` : question;
}

type TypedContent = Extract<PlayableLibraryStep, { kind: "typedAnswer" }>["content"];

type TypedAnswer = { answer: string; content: TypedContent; lesson: LessonLanguage };

async function findTaughtForms(stepId: string): Promise<string[]> {
  const step = await db.query.steps.findFirst({
    columns: {},
    where: { id: stepId },
    with: {
      lesson: {
        columns: {},
        with: {
          sentences: {
            columns: {},
            with: { sentence: { columns: { romanization: true, sentence: true } } },
          },
          words: { columns: {}, with: { word: { columns: { romanization: true, word: true } } } },
        },
      },
    },
  });

  return [
    ...(step?.lesson.sentences.map(({ sentence }) => [sentence.sentence, sentence.romanization]) ??
      []),
    ...(step?.lesson.words.map(({ word }) => [word.word, word.romanization]) ?? []),
  ].flatMap((forms) => forms.filter((form) => form !== null));
}

/**
 * In a language lesson, an answer that only misses accents, or is typed in the language's
 * romanization, is right with the right spelling shown, before any model or saved grade is asked.
 */
async function findCodeVerdict({
  stepId,
  typed,
}: {
  stepId: string;
  typed: TypedAnswer;
}): Promise<LessonAnswerVerdict | null> {
  const { answer, content, lesson } = typed;
  const language = lesson.targetLanguage;

  if (!language || !content.sampleAnswer) {
    return null;
  }

  const practiced = {
    acceptedAnswers: content.acceptedAnswers ?? [],
    answer,
    language,
    sampleAnswer: content.sampleAnswer,
  };

  // Only an answer the taught forms could still refuse is worth reading them for.
  const match =
    matchPracticedAnswer({ ...practiced, taughtForms: [] }) &&
    matchPracticedAnswer({ ...practiced, taughtForms: await findTaughtForms(stepId) });

  return (
    match && {
      answerText: answer,
      checked: true,
      correctAnswer: null,
      corrections: [],
      expected: null,
      feedback: content.reason ?? null,
      isCorrect: true,
      keyPoints: null,
      score: 1,
      spelling: match.spelling,
    }
  );
}

/**
 * Unrecognized paraphrases remain unchecked rather than wrong when no model grades them. A short line of the language
 * they practice has few, so where its list decides, another one is wrong.
 */
function gradeTypedByCode({
  answer,
  content,
  lesson,
  listDecides = false,
}: TypedAnswer & Pick<OpenAnswerGrade, "listDecides">): LessonAnswerVerdict {
  const match = matchTypedAnswer({
    acceptedAnswers: content.acceptedAnswers ?? [],
    answer,
    language: lesson.targetLanguage ?? lesson.language,
  });

  const isTypo = match.kind === "typo" || match.kind === "slip";
  const isClose = isTypo || match.kind === "rounded";
  const isCorrect = match.kind === "exact" || (isClose && !lesson.targetLanguage);

  const isListed =
    listDecides && lesson.targetLanguage !== null && isLineToWrite(content.sampleAnswer);

  return {
    answerText: answer,
    checked: isCorrect || isListed,
    correctAnswer: isCorrect ? null : content.sampleAnswer,
    corrections: [],
    expected: null,
    feedback: content.reason ?? null,
    isCorrect,
    keyPoints: null,
    score: isCorrect ? 1 : null,
    spelling: isCorrect && isTypo ? match.acceptedAnswer : null,
  };
}

function toTypedGrading({ answer, content, lesson }: TypedAnswer): TypedGrading {
  return {
    acceptedAnswers: content.acceptedAnswers ?? [],
    answer,
    keyPoints: content.keyPoints,
    language: lesson.language,
    practicedLanguage: lesson.targetLanguage,
    question: withContext(content.context, content.question),
    sampleAnswer: content.sampleAnswer,
  };
}

/** A right line from memory needs no word more. A longer text is worth a teacher's. */
function isRightLine({
  content,
  grade,
  lesson,
}: Pick<TypedAnswer, "content" | "lesson"> & { grade: TypedAnswerGrade }): boolean {
  return grade.isCorrect && lesson.targetLanguage !== null && isLineToWrite(content.sampleAnswer);
}

function toTypedVerdict({
  answer,
  content,
  grade,
  lesson,
}: TypedAnswer & { grade: TypedAnswerGrade }): LessonAnswerVerdict {
  const feedback = isRightLine({ content, grade, lesson }) ? null : grade.feedback;

  return {
    answerText: answer,
    checked: true,
    correctAnswer: grade.isCorrect ? null : content.sampleAnswer,
    corrections: grade.corrections,
    expected: null,
    // Only the lesson knows what in its case decides the answer, so its reason comes first.
    feedback: content.reason ?? feedback,
    isCorrect: grade.isCorrect,
    keyPoints: grade.keyPoints,
    score: grade.score,
    spelling: grade.isCorrect ? grade.spelling : null,
  };
}

function readTypedAnswer({
  answer,
  lesson,
  step,
}: Pick<OpenAnswerGrade, "answer" | "lesson" | "step">): TypedAnswer | null {
  return step.kind === "typedAnswer" && answer.kind === "typedAnswer"
    ? { answer: answer.text, content: step.content, lesson }
    : null;
}

/** Null when the screen or the answer isn't a typed one. */
export async function gradeTypedStep(input: OpenAnswerGrade): Promise<LessonAnswerVerdict | null> {
  const typed = readTypedAnswer(input);

  if (!typed) {
    return null;
  }

  const matched = await findCodeVerdict({ stepId: input.step.id, typed });

  if (matched || !input.useModel) {
    return matched ?? gradeTypedByCode({ ...typed, listDecides: input.listDecides });
  }

  const asked = {
    analytics: { contentScope: "personal", distinctId: input.userId } as const,
    grading: toTypedGrading(typed),
    question: { stepId: input.step.id },
  };

  const grade = input.staysPrivate ? await gradeForOne(asked) : await gradeForEveryone(asked);

  return toTypedVerdict({ ...typed, grade });
}

/**
 * The verdict code or a model already gives the same written answer, for this learner or another.
 */
export async function findSharedVerdict(
  input: Pick<OpenAnswerGrade, "answer" | "lesson" | "step">,
): Promise<LessonAnswerVerdict | null> {
  const typed = readTypedAnswer(input);
  const matched = typed && (await findCodeVerdict({ stepId: input.step.id, typed }));

  if (matched) {
    return matched;
  }

  const grade =
    typed &&
    (await findSharedGrade({
      grading: toTypedGrading(typed),
      question: { stepId: input.step.id },
    }));

  return grade && toTypedVerdict({ ...typed, grade });
}
