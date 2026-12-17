import { getStopLessonHref } from "@/lib/session/stop-lesson-href";
import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { getUpNext } from "@zoonk/learn/session/set-stops";

export function writtenLessonHref({
  setId,
  stop,
  today,
}: {
  setId: string;
  stop: GoalStop;
  today: GoalTodayView;
}) {
  const { lessonId } = stop;

  return !stop.hold &&
    stop.kind === "lesson" &&
    lessonId &&
    today.lessonStatus[lessonId] === "ready"
    ? getStopLessonHref({ goalId: today.goal.id, setId, stop: { ...stop, lessonId } })
    : null;
}

export function nextLessonHref(today: GoalTodayView) {
  const shown = getUpNext(today.next);
  return shown && writtenLessonHref({ ...shown, today });
}
