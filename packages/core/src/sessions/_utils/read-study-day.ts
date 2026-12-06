import { type Goal } from "@zoonk/db";
import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readPlannedDay } from "../../learner/facts/planned-day";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readTodayPlanSession } from "../../learner/facts/today-plan-session";
import { readUsageTotals } from "../../learner/facts/usage-totals";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { type DayView } from "../day-view";
import { loadUnstartedDayView } from "./load-unstarted-day";
import { planStudyDay, toUnstartedBlocks } from "./plan-study-day";
import { readSavedDayView } from "./read-saved-day-view";
import { type SelectedDayPlan } from "./selected-day-plan";
import { type SessionDayContext } from "./session-placement";

export type ReadStudyDay = {
  /** The goal's exam blueprint, read once for the day and whatever else the request shows. */
  blueprint: LearnerExamBlueprint | null;
  selection: SelectedDayPlan | null;
  session: DayView;
  timeZone: string;
};

/** The blocks Today shows before Start builds the day; the Plan and the challenge screen read today from them. */
export async function previewTodayBlocks(userId: string, goalId: string, timeZone: string) {
  const planned = await readPlannedDay(userId, goalId, timeZone, false);
  return toUnstartedBlocks(planned?.day.blocks ?? []);
}

/** Reads never move a zone, settle a plan, stamp a queue or create the day's session. */
export async function readStudyDay({
  goal,
  now,
  showsMapReview = false,
  timeZone: requestedZone,
  userId,
}: {
  goal: Goal;
  now: Date;
  showsMapReview?: boolean;
  timeZone?: string;
  userId: string;
}): Promise<ReadStudyDay | null> {
  const timeZone = getAnswerTimeZone({ goal, timeZone: requestedZone });
  const localDate = getDateInTimeZone({ date: now, timeZone });

  const [saved, blueprint] = await Promise.all([
    readTodayPlanSession(userId, goal.id, timeZone),
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  if (saved) {
    return {
      blueprint,
      selection: null,
      session: await readSavedDayView({
        blueprint,
        session: saved,
        showsMapReview,
        timeZone,
        userId,
        weekDate: localDate,
      }),
      timeZone,
    };
  }

  const preview = await readPlannedDay(userId, goal.id, timeZone, showsMapReview);

  if (!preview) {
    return null;
  }

  const { day: plannedDay, selection } = preview;

  const context: SessionDayContext = {
    blueprint,
    goal,
    localDate,
    now,
    readSubscription: readActiveSubscription,
    showsMapReview,
    timeZone,
    userId,
  };

  const day = await planStudyDay({
    ...context,
    plannedDay,
    readPreparation: () => readPreparationInputs(userId, goal.id),
    readUsage: () => readUsageTotals(userId),
    selection,
  });

  return {
    blueprint,
    selection,
    session: await loadUnstartedDayView({ context, day, selection }),
    timeZone,
  };
}
