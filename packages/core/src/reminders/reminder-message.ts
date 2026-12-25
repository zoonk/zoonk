import { MS_PER_DAY } from "@zoonk/utils/date";
import { type GoalStop } from "../stops/goal-next-contract";

type ReminderSituation = "continue" | "exam" | "next";

export type GoalWithNext = {
  /** Whole days until the goal's exam in its last 30 days; null outside them and for other goals. */
  daysToExam: number | null;
  goalId: string;
  goalTitle: string;
  next: Pick<GoalStop, "kind" | "title">;
  started: boolean;
};

export type ReminderMessage = Omit<GoalWithNext, "started"> & {
  /** The learner's local day, counted in whole days, which the wording rotates by. */
  day: number;
  situation: ReminderSituation;
};

function getSituation({ daysToExam, started }: GoalWithNext): ReminderSituation {
  if (started) {
    return "continue";
  }

  return daysToExam === null ? "next" : "exam";
}

/** Names what comes next in the first goal. */
export function pickReminderMessage({
  goals,
  localDate,
}: {
  goals: readonly [GoalWithNext, ...GoalWithNext[]];
  localDate: Date;
}): ReminderMessage {
  const [goal] = goals;
  const { daysToExam, goalId, goalTitle, next } = goal;

  return {
    day: Math.round(localDate.getTime() / MS_PER_DAY),
    daysToExam,
    goalId,
    goalTitle,
    next,
    situation: getSituation(goal),
  };
}
