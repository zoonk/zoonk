import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type LessonScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { db, jsonAt } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { loadVisitRuns } from "../../lesson-player/_utils/lesson-runs";
import { practiceAnswers } from "../../lesson-player/_utils/practice-answers";
import { needsPrivateCheck } from "../../lesson-player/_utils/private-check";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import { type LessonStepAnswer, lessonStepAnswerSchema } from "../../lesson-player/contract";
import { gradeStepAnswer } from "../../lesson-player/grade-step-answer";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { visibleTable } from "../../library/activities/templates/fill-table";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";

type SnapshotAnswer = NonNullable<LessonScopeContext["answer"]>;

type RecordedPlace = { mistakeId?: string; stepId: string; userId: string };

async function findLatestAttempt({ mistakeId, stepId, userId }: RecordedPlace) {
  return db.query.attempts.findFirst({
    columns: { answer: true, isCorrect: true },
    orderBy: { answeredAt: "desc" },
    where: {
      userId,
      ...(mistakeId
        ? { RAW: (row) => jsonAt(row.answer, ["practiceMistakeId"]).eq(mistakeId) }
        : { ...NOT_MISTAKE_PRACTICE, stepId }),
    },
  });
}

/** Whether the grader that reads the cue accepted this reply, which code alone can't tell. */
async function isAcceptedReply({
  answer,
  ...place
}: RecordedPlace & { answer: Extract<LessonStepAnswer, { kind: "reply" }> }): Promise<boolean> {
  const attempt = await findLatestAttempt(place);
  const saved = lessonStepAnswerSchema.safeParse(attempt?.answer);

  return (
    attempt?.isCorrect === true &&
    saved.success &&
    saved.data.kind === "reply" &&
    isDeepStrictEqual(saved.data.arrangedWords, answer.arrangedWords)
  );
}

/** Model-graded answers must use the recorded verdict the learner actually saw. */
async function getRecordedAnswer({
  answer,
  mistakeId,
  step,
  userId,
}: {
  mistakeId?: string;
  answer: Extract<LessonStepAnswer, { kind: "spokenAnswer" | "typedAnswer" }>;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<SnapshotAnswer | null> {
  const attempt = await findLatestAttempt({ mistakeId, stepId: step.id, userId });

  if (!attempt) {
    return null;
  }

  const correctAnswer =
    (step.kind === "typedAnswer" && step.content.sampleAnswer) ||
    (step.kind === "spokenAnswer" && step.content.targetText) ||
    null;

  return {
    correctAnswer: attempt.isCorrect ? null : correctAnswer,
    feedback: null,
    isCorrect: attempt.isCorrect,
    selectedAnswer: answer.text,
  };
}

type RecordedCheck = { answer: unknown; isCorrect?: boolean };

export async function findPrivateCheck({
  finishedAt,
  learner,
  lessonId,
  stepId,
}: {
  finishedAt: Date | null;
  learner: LearnerScope;
  lessonId: string;
  stepId: string;
}): Promise<RecordedCheck | null> {
  const { userId } = learner;
  const { runs } = await loadVisitRuns({ ...learner, finishedAt, lessonId, until: new Date() });
  const since = runs[0]?.startedAt;

  if (!since) {
    return null;
  }

  const retry = practiceAnswers(runs).findLast((item) => item.stepId === stepId);

  if (retry) {
    return retry;
  }

  return db.query.attempts
    .findFirst({
      columns: { answer: true, isCorrect: true },
      orderBy: { answeredAt: "desc" },
      where: { ...NOT_MISTAKE_PRACTICE, answeredAt: { gte: since }, stepId, userId },
    })
    .then((row) => row ?? null);
}

function checkedActivityAnswer({
  answer,
  language,
  recorded,
  step,
}: {
  answer: LessonStepAnswer;
  language: string;
  recorded?: RecordedCheck | null;
  step: PlayableLibraryStep;
}): SnapshotAnswer | null {
  const saved = lessonStepAnswerSchema.safeParse(recorded?.answer);

  if (!saved.success || saved.data.kind !== "activity" || !isDeepStrictEqual(saved.data, answer)) {
    return null;
  }

  const graded = gradeStepAnswer({ answer: saved.data, language, step });

  if (!graded) {
    return null;
  }

  const table =
    step.kind === "activity" && step.content.template === "fillTable"
      ? visibleTable(step.content.fields, language)
      : undefined;

  const expected =
    graded.readings?.kind === "scene"
      ? graded.readings.outcomes.map(({ correct, fair }) => ({ correct, fair }))
      : (graded.expected ??
        (step.kind === "activity" && step.content.check.kind === "numeric"
          ? step.content.check.inputs
          : null));

  return {
    correctAnswer: expected ? JSON.stringify(expected) : null,
    feedback: graded.feedback,
    isCorrect: recorded?.isCorrect ?? graded.isCorrect,
    selectedAnswer: JSON.stringify({ ...saved.data.answer, table }),
  };
}

export async function getAnswerContext({
  answer,
  recorded,
  language,
  mistakeId,
  step,
  targetLanguage,
  userId,
}: {
  answer: LessonStepAnswer;
  recorded?: RecordedCheck | null;
  mistakeId?: string;
  language: string;
  step: PlayableLibraryStep;
  targetLanguage: string | null;
  userId: string;
}): Promise<SnapshotAnswer | null> {
  if (needsPrivateCheck(step)) {
    return checkedActivityAnswer({ answer, language, recorded, step });
  }

  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return getRecordedAnswer({ answer, mistakeId, step, userId });
  }

  const stored = toStoredAnswer({ answer, language: targetLanguage, step });
  const graded = gradeStepAnswer({ answer: stored, language, step });

  if (!graded?.answerText) {
    return null;
  }

  return {
    correctAnswer: graded.correctAnswer,
    feedback: graded.feedback,
    isCorrect:
      graded.isCorrect ||
      (stored.kind === "reply" &&
        (await isAcceptedReply({ answer: stored, mistakeId, stepId: step.id, userId }))),
    selectedAnswer: graded.answerText,
  };
}
