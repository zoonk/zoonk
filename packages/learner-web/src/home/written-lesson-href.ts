import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { getStopLessonHref } from "../lib/session/stop-lesson-href";

type WrittenLessons = Pick<GoalLearnView, "goal" | "lessonStatus">;

export function writtenLessonHref({
  learn: { goal, lessonStatus },
  stop,
}: {
  learn: WrittenLessons;
  stop: GoalStop;
}) {
  const { lessonId } = stop;

  return !stop.hold && stop.kind === "lesson" && lessonId && lessonStatus[lessonId] === "ready"
    ? getStopLessonHref({ goalId: goal.id, stop: { ...stop, lessonId } })
    : null;
}

export function nextLessonHref({ cover, next, ...learn }: GoalLearnView) {
  return cover === "stop" && next ? writtenLessonHref({ learn, stop: next }) : null;
}
