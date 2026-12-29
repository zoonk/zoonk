import { type LearnerWord } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";

const MONTH = 30;
const FOUR_MONTHS = 120;

export const WORD_INTERVAL_DAYS = [
  1,
  3,
  DAYS_PER_WEEK,
  2 * DAYS_PER_WEEK,
  MONTH,
  2 * MONTH,
  FOUR_MONTHS,
];

const LAST_STAGE = WORD_INTERVAL_DAYS.length - 1;

/** Every day is the learner's own, at UTC midnight. */
export type WordSchedule = Pick<LearnerWord, "dueOn" | "recalledOn" | "stage">;

function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * MS_PER_DAY);
}

function dueAfter(day: Date, stage: number): Date {
  return addDays(day, WORD_INTERVAL_DAYS[stage] ?? 1);
}

export function startSchedule(learnedOn: Date): WordSchedule {
  return { dueOn: dueAfter(learnedOn, 0), recalledOn: null, stage: 0 };
}

/** The last day the learner met it. One never recalled was last met when its lesson taught it. */
function getLastMetOn({
  dueOn,
  learnedAt,
  recalledOn,
}: WordSchedule & Pick<LearnerWord, "learnedAt">) {
  return recalledOn ?? (dueOn ? addDays(dueOn, -1) : toUTCMidnight(learnedAt));
}

/**
 * Where an answer that had to come up with the word leaves it, or null where it was. A right one
 * moves it on once a day, by as much as the days since they last met it already prove. A wrong one
 * starts it over, the same day's right answers included, so it's back tomorrow.
 */
export function moveSchedule({
  isRight,
  today,
  word,
}: {
  isRight: boolean;
  today: Date;
  word: WordSchedule & Pick<LearnerWord, "learnedAt">;
}): WordSchedule | null {
  const days = Math.round((today.getTime() - getLastMetOn(word).getTime()) / MS_PER_DAY);
  const wasTaughtToday = word.recalledOn === null && days <= 0;

  if (days < 0 || wasTaughtToday || (isRight && days === 0)) {
    return null;
  }

  if (!isRight) {
    return { dueOn: dueAfter(today, 0), recalledOn: today, stage: 0 };
  }

  const proven = WORD_INTERVAL_DAYS.findLastIndex((interval) => interval <= days);
  const stage = Math.min(Math.max(word.stage + 1, proven), LAST_STAGE);

  return { dueOn: dueAfter(today, stage), recalledOn: today, stage };
}
