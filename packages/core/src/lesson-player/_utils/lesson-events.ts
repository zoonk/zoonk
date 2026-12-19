import "server-only";
import { type LearningEvent } from "@zoonk/db";
import { after } from "next/server";
import { type AnalyticsEvent } from "../../analytics/events";
import { trackLearnerEvents } from "../../analytics/track-learner-event";

type LessonRun = Pick<LearningEvent, "goalId" | "id" | "lessonKind" | "userId">;

function toLessonProperties({ lessonId, run }: { lessonId: string; run: LessonRun }) {
  return {
    goal_id: run.goalId,
    lessonKind: run.lessonKind ?? "library",
    lesson_id: lessonId,
    run_id: run.id,
  };
}

export function trackLessonStarted({
  isGuest,
  lessonId,
  run,
  stepCount,
}: {
  isGuest: boolean;
  lessonId: string;
  run: LessonRun;
  stepCount: number;
}): void {
  const events: AnalyticsEvent[] = [
    { name: "Lesson Started", properties: { ...toLessonProperties({ lessonId, run }), stepCount } },
    ...(isGuest
      ? [{ name: "Guest Lesson Started", properties: { lesson_id: lessonId } } as const]
      : []),
  ];

  after(() => trackLearnerEvents({ events, goalId: run.goalId, userId: run.userId }));
}

export function trackLessonCompleted({
  completion,
  lessonId,
  run,
}: {
  completion: {
    correctCount: number;
    incorrectCount: number;
    isFirstCompletion: boolean;
    seconds: number;
  };
  lessonId: string;
  run: LessonRun;
}): void {
  const event: AnalyticsEvent = {
    name: "Lesson Completed",
    properties: {
      ...toLessonProperties({ lessonId, run }),
      correct: completion.correctCount,
      first_completion: completion.isFirstCompletion,
      questions: completion.correctCount + completion.incorrectCount,
      seconds: completion.seconds,
    },
  };

  after(() => trackLearnerEvents({ events: [event], goalId: run.goalId, userId: run.userId }));
}
