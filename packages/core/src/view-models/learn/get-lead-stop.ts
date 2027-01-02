import "server-only";
import { loadTodayExam } from "../../exams/view/load-today-exam";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { readGoalStops, readStudiedGoal, tagGoalDay } from "../../learner/facts/goal-next";
import { findNext } from "../../stops/_utils/learn-stops";
import { type GoalStop } from "../../stops/goal-next-contract";
import { admitGoalDay } from "../_utils/admit-goal-day";
import { pickCover } from "./_utils/pick-home";

/**
 * The stop Learn leads with in the open goal, without reading the rest of Learn. Null when it leads
 * with something else, such as the exam's day, or with lessons nobody has outlined yet.
 */
export async function getLeadStop({ timeZone }: { timeZone?: string }): Promise<GoalStop | null> {
  "use cache: private";

  const admission = await admitGoalDay();

  if (admission.status !== "admitted") {
    return null;
  }

  const { goal, now } = await readStudiedGoal(admission.owned.goal, timeZone);

  tagGoalDay(goal.userId);

  const [agenda, { exam, examOver }] = await Promise.all([
    readGoalStops(goal.userId, goal.id, goal.timezone),
    loadTodayExam({ goal, today: getActivityDay({ finishedAt: now, goal }) }),
  ]);

  if (!agenda) {
    return null;
  }

  const next = agenda.status === "study" ? findNext(agenda) : agenda.datedMock;

  const cover = pickCover({
    exam,
    examOver: examOver && agenda.status !== "finished",
    next,
    rebuild: null,
  });

  return cover === "stop" ? next : null;
}
