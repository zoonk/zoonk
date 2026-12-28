import { type LessonViewer } from "../lesson-player-types";
import { type HeldLesson, readDeviceAnswers } from "../use-held-answers";
import { getDeviceOwner } from "./device-owner";
import { type UnsentAnswer, dropUnsentAnswer, keepUnsentAnswer } from "./unsent-answers";

export type UngradedAnswers = ReturnType<typeof ungradedAnswers>;

/**
 * What the learner wrote for a check that waits for the lesson's start: only the server grades it,
 * so it comes back as they left it, to check again.
 */
export function ungradedAnswers({ lesson, viewer }: { lesson: HeldLesson; viewer: LessonViewer }) {
  const read = () =>
    readDeviceAnswers({ lesson, viewer }).filter(({ answer }) => answer.isCorrect === null);

  const drop = (stepId: string) => {
    for (const { answer, owner } of read()) {
      if (answer.stepId === stepId) {
        dropUnsentAnswer({ attemptId: answer.attemptId, learnerId: owner, lessonId: lesson.id });
      }
    }
  };

  const keep = (answer: Omit<UnsentAnswer, "answeredAt" | "isCorrect" | "runId">) => {
    drop(answer.stepId);

    keepUnsentAnswer({
      answer: { ...answer, answeredAt: new Date().toISOString(), isCorrect: null, runId: null },
      learnerId: getDeviceOwner(viewer),
      lessonId: lesson.id,
    });
  };

  return { drop, keep, read };
}
