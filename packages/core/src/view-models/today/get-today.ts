import "server-only";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type z } from "zod";
import { type Allowance } from "../../entitlements/contract";
import { type ExamMomentView } from "../../exams/view/exam-view-contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { readGoalNext, readGoalStops, readStudiedGoal } from "../../learner/facts/goal-next";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { type GoalUploadRequest } from "../../library/sources/goal-upload-request";
import { measureLessons } from "../../plans/_utils/goal-number";
import { readPathItems } from "../../plans/path/path-items";
import { getStartOfWeek } from "../../plans/path/plan-date";
import { measurePreparation } from "../../preparation/section-preparation";
import { type TodayStudySessionInput } from "../../sessions/contract";
import { type GoalDayAdmission, admitGoalDay, toPreparingGoal } from "../_utils/admit-goal-day";
import { loadGoalDay, loadLessonStatus } from "../_utils/goal-day";
import { type todayViewSchema } from "./today-contract";
import { type GoalTodayNoticeKind, pickGoalTodayNotice } from "./today-notice";

type TodayFields = z.infer<typeof todayViewSchema>;

/** Today, read from what comes next in the goal. */
export type GoalTodayView = Omit<TodayFields, "notice"> & {
  allowance: Allowance | null;
  /** The exam's eve, its day and what follows it; null on every other day. */
  exam: ExamMomentView | null;
  /** The one notice Today shows, the most pressing first; null when nothing needs saying. */
  notice: GoalTodayNoticeKind | null;
  /** The document research couldn't read, asked of the learner until they upload or dismiss it. */
  uploadRequest: GoalUploadRequest | null;
};

export type GoalTodayResult =
  | Exclude<GoalDayAdmission, { status: "admitted" }>
  | { status: "ready"; today: GoalTodayView };

type Admitted = Extract<GoalDayAdmission, { status: "admitted" }>["owned"];

/** Exam goals measure preparation; other goals the share of their path's lessons studied or known. */
async function loadProgress({
  now,
  owned: { goal, userId },
  today,
  timeZone,
}: {
  now: Date;
  owned: Admitted;
  today: Date;
  timeZone: string;
}): Promise<TodayFields["progress"]> {
  if (goal.kind === "explain") {
    return null;
  }

  if (goal.kind === "exam") {
    const inputs = await readPreparationInputs(userId, goal.id);
    const weekStart = getStartOfLocalDay({ localDate: getStartOfWeek(today), timeZone });
    const value = measurePreparation({ ...inputs, asOf: now }).value;
    const before = measurePreparation({ ...inputs, asOf: weekStart }).value;
    return { measure: "preparation", value, weekGain: value - before };
  }

  const { value, ...lessons } = measureLessons((await readPathItems(userId, goal.id)) ?? []);
  return { lessons, measure: "lessons", value };
}

async function readAdmittedToday({
  owned,
  timeZone,
}: {
  owned: Admitted;
  timeZone?: string;
}): Promise<GoalTodayResult> {
  const { goal, now } = await readStudiedGoal(owned.goal, timeZone);
  const { id, timezone: zone, userId } = goal;

  const [next, loaded, progress] = await Promise.all([
    readGoalNext(userId, id, zone),
    loadGoalDay({ goal, next: readGoalStops(userId, id, zone), now }),
    loadProgress({ now, owned, timeZone: zone, today: getActivityDay({ finishedAt: now, goal }) }),
  ]);

  if (!next || !loaded) {
    return toPreparingGoal(goal);
  }

  const { day, pronunciationDue } = loaded;

  return {
    status: "ready",
    today: {
      ...day,
      lessonStatus: await loadLessonStatus(
        next.status === "study" ? [...next.block.stops, next.returning] : [],
      ),
      next,
      notice: pickGoalTodayNotice({ ...day, practice: pronunciationDue }),
      progress,
    },
  };
}

/**
 * Today for the signed-in learner's goal: what comes next, the day's missions, the week and the
 * goal's measure. It makes no write: a stop's start makes the day's record.
 */
export async function getToday(input: TodayStudySessionInput): Promise<GoalTodayResult> {
  "use cache: private";

  const admission = await admitGoalDay(input.goalId);

  if (admission.status !== "admitted") {
    return admission;
  }

  const { goal, userId } = admission.owned;

  return inLearnerScript(
    await readAdmittedToday({ owned: admission.owned, timeZone: input.timeZone }),
    { language: getGoalContentLanguage(goal), learnerText: ["displayName"], userId },
  );
}
