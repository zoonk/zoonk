const ADULT_AGE = 18;
const LAST_MONTH = 12;

export type BirthAnswer = { birthMonth?: number; birthYear?: number };

/**
 * From which day someone born then is surely an adult, or the one thing still to ask. A year alone
 * leaves the last day of December open, so only whoever turns 18 this year is asked for the month. A
 * year still to come is a slip, and asked again.
 */
export function findAdultDay({
  birthMonth,
  birthYear,
  today,
}: BirthAnswer & { today: Date }): "month" | "year" | Date {
  const thisYear = today.getUTCFullYear();

  if (birthYear === undefined || birthYear > thisYear) {
    return "year";
  }

  const turnsAdultIn = birthYear + ADULT_AGE;

  if (turnsAdultIn === thisYear && birthMonth === undefined) {
    return "month";
  }

  const month = turnsAdultIn === thisYear && birthMonth !== undefined ? birthMonth : LAST_MONTH;
  const surelyAdultOn = new Date(Date.UTC(turnsAdultIn, month, 1));
  const day = new Date(Date.UTC(thisYear, today.getUTCMonth(), today.getUTCDate()));

  return surelyAdultOn < day ? day : surelyAdultOn;
}
