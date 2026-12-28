import { lessonStepAnswerSchema } from "@zoonk/core/lesson-player/contract";
import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";
import { type HeldLesson } from "../use-held-answers";

const unsentAnswerSchema = z.object({
  answer: lessonStepAnswerSchema,
  answeredAt: z.iso.datetime(),
  attemptId: z.string(),
  /** Given before the lesson's start gave a run. */
  beforeRun: z.boolean().optional(),
  durationMs: z.number(),
  /** Null for one only the server grades, which the learner checks again. */
  isCorrect: z.boolean().nullable(),
  runId: z.string().nullable(),
  stepId: z.string(),
  usedHelp: z.boolean(),
});

export type UnsentAnswer = z.infer<typeof unsentAnswerSchema>;

type LearnerLesson = { learnerId: string; lessonId: string };

function getKey({ attemptId, learnerId, lessonId }: LearnerLesson & { attemptId: string }) {
  return `lesson-unsent:${learnerId}:${lessonId}:${attemptId}`;
}

/** Oldest first; entries that don't parse are left out. */
export function readUnsentAnswers({ learnerId, lessonId }: LearnerLesson): UnsentAnswer[] {
  return deviceStorage
    .keys(getKey({ attemptId: "", learnerId, lessonId }))
    .flatMap((key) => {
      const parsed = unsentAnswerSchema.safeParse(deviceStorage.getJson(key));
      return parsed.success ? [parsed.data] : [];
    })
    .toSorted((first, second) => Date.parse(first.answeredAt) - Date.parse(second.answeredAt));
}

export function keepUnsentAnswer({ answer, ...lesson }: LearnerLesson & { answer: UnsentAnswer }) {
  deviceStorage.set(getKey({ ...lesson, attemptId: answer.attemptId }), JSON.stringify(answer));
}

export function dropUnsentAnswer(entry: LearnerLesson & { attemptId: string }) {
  deviceStorage.remove(getKey(entry));
}

/**
 * Kept without a run, an answer can come back to a lesson written again since. It still counts on a
 * screen that's still there and grades it as the learner saw it graded.
 */
export function stillCounts({
  answer,
  lesson,
}: {
  answer: UnsentAnswer;
  lesson: HeldLesson;
}): boolean {
  const { isCorrect, stepId } = answer;
  const step = lesson.steps.find((item) => item.id === stepId);

  const sameGrade =
    isCorrect === null ||
    (step &&
      gradeStepAnswer({ answer: answer.answer, language: lesson.language, step })?.isCorrect ===
        isCorrect);

  return Boolean(step && sameGrade && Date.now() - Date.parse(answer.answeredAt) < MS_PER_WEEK);
}
