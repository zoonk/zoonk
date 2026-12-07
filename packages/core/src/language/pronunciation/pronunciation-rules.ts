import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";

const PRONUNCIATION_LADDER_DAYS = [1, 3, DAYS_PER_WEEK] as const;

/** Saying a sentence tires more than a word, so a round asks for fewer. */
export const MAX_PRONUNCIATION_ROUND_SENTENCES = 5;

export type PronunciationSchedule = { dueAt: Date | null; stage: number };

function startOfLocalDayAfter({
  days,
  now,
  timeZone,
}: {
  days: number;
  now: Date;
  timeZone: string;
}): Date {
  const today = getDateInTimeZone({ date: now, timeZone });

  return getStartOfLocalDay({ localDate: new Date(today.getTime() + days * MS_PER_DAY), timeZone });
}

export function nextPronunciationDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  const [firstWait] = PRONUNCIATION_LADDER_DAYS;
  return startOfLocalDayAfter({ days: firstWait, now, timeZone });
}

export function schedulePronunciationMiss(input: {
  now: Date;
  timeZone: string;
}): PronunciationSchedule {
  return { dueAt: nextPronunciationDay(input), stage: 0 };
}

export function nextPronunciationReview({
  isCorrect,
  now,
  stage,
  timeZone,
}: {
  isCorrect: boolean;
  now: Date;
  stage: number;
  timeZone: string;
}): PronunciationSchedule {
  if (!isCorrect) {
    return schedulePronunciationMiss({ now, timeZone });
  }

  const nextStage = stage + 1;
  const wait = PRONUNCIATION_LADDER_DAYS[nextStage];

  if (wait === undefined) {
    return { dueAt: null, stage: nextStage };
  }

  return { dueAt: startOfLocalDayAfter({ days: wait, now, timeZone }), stage: nextStage };
}
