const ADULT_AGE = 18;
const LAST_MONTH = 12;
const LAST_DAY = 31;

export type BirthAnswer = { birthMonth?: number; birthYear?: number };

function toDay(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}

/**
 * Kept while the month is still asked: by this day everyone who turns 18 this year has. No answer
 * with a month ever lands on it, so it also says which year they gave, and nobody trades it for an
 * older one.
 */
function getMonthAskedDay(today: Date): Date {
  return toDay(today.getUTCFullYear(), LAST_MONTH - 1, LAST_DAY);
}

type AdultDay = {
  /** From which day they're surely an adult, to keep. Null when they gave no year. While the month is asked it's no answer yet, so read it with `readAge`. */
  adultOn: Date | null;
  needs: "birthMonth" | "birthYear" | null;
};

/**
 * What to keep of an answer, and what's still to ask. A year alone leaves the last day of December
 * open, so only whoever turns 18 this year is asked for the month. The first answer stands. A year
 * still to come is a slip, and asked again.
 */
export function findAdultDay({
  birthMonth,
  birthYear,
  saved,
  today,
}: BirthAnswer & { saved: Date | null; today: Date }): AdultDay {
  const thisYear = today.getUTCFullYear();
  const day = toDay(thisYear, today.getUTCMonth(), today.getUTCDate());
  const monthAskedDay = getMonthAskedDay(today);
  const awaitsMonth = saved !== null && saved > day && saved.getTime() === monthAskedDay.getTime();

  if (saved && !awaitsMonth) {
    return { adultOn: saved, needs: null };
  }

  const year = awaitsMonth ? thisYear - ADULT_AGE : birthYear;

  if (year === undefined || year > thisYear) {
    return { adultOn: null, needs: "birthYear" };
  }

  const turnsAdultIn = year + ADULT_AGE;

  if (turnsAdultIn === thisYear && birthMonth === undefined && day < monthAskedDay) {
    return { adultOn: monthAskedDay, needs: "birthMonth" };
  }

  const month = turnsAdultIn === thisYear ? (birthMonth ?? LAST_MONTH - 1) : LAST_MONTH;
  const surelyAdultOn = toDay(turnsAdultIn, month, 1);
  return { adultOn: surelyAdultOn < day ? day : surelyAdultOn, needs: null };
}

/**
 * What the day someone's profile keeps says about them now. Everything but the write reads it here: a
 * year whose month was never given is a question still open, and no day of theirs.
 */
export function readAge({ saved, today }: { saved: Date | null; today: Date }): AdultDay {
  const { adultOn, needs } = findAdultDay({ saved, today });
  return { adultOn: needs ? null : adultOn, needs };
}
