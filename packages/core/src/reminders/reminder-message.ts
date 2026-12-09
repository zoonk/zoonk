import { MS_PER_DAY } from "@zoonk/utils/date";
import { type GoalStop } from "../sets/set-contract";

const REMINDER_TITLE_VARIANTS = 7;
const REMINDER_BODY_VARIANTS = 3;

type ReminderSituation = "continue" | "exam" | "next";

export type GoalWithNext = {
  /** Whole days until the goal's exam in its last 30 days; null outside them and for other goals. */
  daysToExam: number | null;
  goalId: string;
  goalTitle: string;
  next: Pick<GoalStop, "kind" | "minutes" | "title">;
  started: boolean;
};

export type ReminderMessage = Omit<GoalWithNext, "started"> & {
  bodyVariant: number;
  otherGoals: number;
  situation: ReminderSituation;
  titleVariant: number;
};

function getSituation({ daysToExam, started }: GoalWithNext): ReminderSituation {
  if (started) {
    return "continue";
  }

  return daysToExam === null ? "next" : "exam";
}

/**
 * Names what comes next in the first goal and counts the rest. Wording rotates by the learner's
 * local day, so a title doesn't repeat within a week.
 */
export function pickReminderMessage({
  goals,
  localDate,
}: {
  goals: readonly [GoalWithNext, ...GoalWithNext[]];
  localDate: Date;
}): ReminderMessage {
  const [goal, ...rest] = goals;
  const { daysToExam, goalId, goalTitle, next } = goal;
  const day = Math.round(localDate.getTime() / MS_PER_DAY);

  return {
    bodyVariant: day % REMINDER_BODY_VARIANTS,
    daysToExam,
    goalId,
    goalTitle,
    next,
    otherGoals: rest.length,
    situation: getSituation(goal),
    titleVariant: day % REMINDER_TITLE_VARIANTS,
  };
}
