import "server-only";
import { type TypedAnswerGrade } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { matchTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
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

/** Unrecognized paraphrases remain unchecked rather than wrong when no model grades them. */
function gradeTypedByCode({ answer, content, lesson }: TypedAnswer): LessonAnswerVerdict {
  const match = matchTypedAnswer({
    acceptedAnswers: content.acceptedAnswers ?? [],
    answer,
    language: lesson.targetLanguage ?? lesson.language,
  });

  const isTypo = match.kind === "typo" || match.kind === "slip";
  const isClose = isTypo || match.kind === "rounded";
  const isCorrect = match.kind === "exact" || (isClose && !lesson.targetLanguage);

  return {
    answerText: answer,
    checked: isCorrect,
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

function toTypedVerdict({
  answer,
  content,
  grade,
}: Pick<TypedAnswer, "answer" | "content"> & { grade: TypedAnswerGrade }): LessonAnswerVerdict {
  return {
    answerText: answer,
    checked: true,
    correctAnswer: grade.isCorrect ? null : content.sampleAnswer,
    corrections: grade.corrections,
    expected: null,
    // Only the lesson knows what in its case decides the answer, so its reason comes first.
    feedback: content.reason ?? grade.feedback,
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

  if (!typed || !input.useModel) {
    return typed && gradeTypedByCode(typed);
  }

  const asked = {
    analytics: { contentScope: "personal", distinctId: input.userId } as const,
    grading: toTypedGrading(typed),
    question: { stepId: input.step.id },
  };

  const grade = input.staysPrivate ? await gradeForOne(asked) : await gradeForEveryone(asked);

  return toTypedVerdict({ ...typed, grade });
}

/** The verdict a model already gave the same written answer, for this learner or another. */
export async function findSharedVerdict(
  input: Pick<OpenAnswerGrade, "answer" | "lesson" | "step">,
): Promise<LessonAnswerVerdict | null> {
  const typed = readTypedAnswer(input);

  const grade =
    typed &&
    (await findSharedGrade({
      grading: toTypedGrading(typed),
      question: { stepId: input.step.id },
    }));

  return grade && toTypedVerdict({ ...typed, grade });
}
