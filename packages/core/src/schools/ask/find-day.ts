import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { toWords } from "./words";

const MONTHS = 12;
const LONGEST_MONTH = 31;
/** "5 de dezembro" and "December 5th": the number is at most this far from its month. */
const NEAR = 2;

type Found = { day: string; used: number[] };

function findPhrase(words: readonly string[], phrase: readonly string[]): number[] | null {
  const start = words.findIndex((_, at) =>
    phrase.every((word, index) => words[at + index] === word),
  );

  return start === -1 || phrase.length === 0 ? null : phrase.map((_, index) => start + index);
}

function toUtc(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** What the language calls the last seven days: "today", "ontem", "Tuesday", "segunda" for "segunda-feira". */
function listDayNames({ locale, today }: { locale: string; today: string }) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "long" });

  return Array.from({ length: DAYS_PER_WEEK }, (_, back) => {
    const day = addIsoDays({ day: today, days: -back });
    const name = toWords(weekday.format(toUtc(day)));
    const said = relative.format(-back, "day");
    // Without a word of its own it's "3 days ago", which nobody types.
    const own = /\d/u.test(said) ? [] : [toWords(said)];
    return { day, names: [...own, name, name.slice(0, 1)] };
  });
}

function findDate({
  locale,
  today,
  words,
}: {
  locale: string;
  today: string;
  words: readonly string[];
}): Found | null {
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  const year = Number(today.slice(0, "YYYY".length));

  const names = Array.from({ length: MONTHS }, (_, month) =>
    toWords(format.format(new Date(Date.UTC(year, month, 1)))),
  );

  const at = words.findIndex((word) => names.some((name) => name.join(" ") === word));
  const month = names.findIndex((name) => name.join(" ") === words[at]);

  const near = words
    .map((word, index) => ({ index, number: Number(/^\d{1,2}/u.exec(word)?.[0]) }))
    .find(
      ({ index, number }) => Math.abs(index - at) <= NEAR && number >= 1 && number <= LONGEST_MONTH,
    );

  if (at === -1 || !near) {
    return null;
  }

  const toDay = (inYear: number) =>
    new Date(Date.UTC(inYear, month, near.number)).toISOString().slice(0, 10);

  const thisYear = toDay(year);
  return { day: thisYear <= today ? thisYear : toDay(year - 1), used: [at, near.index] };
}

/** The day a sentence names, today or the last one that was called that. Nobody is counted ahead of time. */
export function findDay({
  locale,
  today,
  without = [],
  words: every,
}: {
  locale: string;
  today: string;
  /** Words that already said something else: the 6 of "6A" is no day. */
  without?: readonly number[];
  words: readonly string[];
}): Found | null {
  const words = every.map((word, at) => (without.includes(at) ? "" : word));
  const given = { locale, today, words };

  const [named] = listDayNames(given).flatMap(({ day, names }) =>
    names.flatMap((name) => {
      const used = findPhrase(words, name);
      return used ? [{ day, used }] : [];
    }),
  );

  return findDate(given) ?? named ?? null;
}
