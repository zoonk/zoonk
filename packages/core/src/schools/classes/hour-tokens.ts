import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { type Cycle } from "../places/place-schema";

export type HourToken =
  | { day: number; kind: "day" }
  | { kind: "every" }
  | { kind: "slot"; slot: number }
  | { kind: "through" }
  | { kind: "time"; minutes: number }
  | { kind: "unread"; text: string }
  | { kind: "week" };

/** What one stretch of the text is. Nothing for a word that only joins two others. */
type Found = { length: number; token: HourToken | null };

type Place = {
  cycle: Cycle;
  last: HourToken["kind"] | undefined;
  names: ReadonlyMap<string, number>;
  rest: string;
  uses12Hours: boolean;
};

const WEEKDAYS: readonly number[] = Array.from({ length: 7 }, (_, index) => index + 1);
/** A Monday, to ask each language what it calls the days from there. */
const A_MONDAY = Date.parse("2024-01-01T00:00:00Z");
const SHORTEST_DAY = 2;
const MINUTES_IN_AN_HOUR = 60;
const HOURS_IN_A_DAY = 24;
const NOON = 12;
/** With no morning or afternoon said, no school starts at 3 in the night. */
const FIRST_MORNING_HOUR = 7;
const FIRST_LETTER = "a".codePointAt(0) ?? 0;

/** What joins one day or time to the next, in the app's languages. */
const JOINS = new Set(
  "and e y et und i ve と 그리고 at as a las les um alle o os on em en am den im de del da do das dos la le lo el il the from every each days dias jours tage giorni".split(
    " ",
  ),
);

const EVERY_DAY = new Set(
  "daily weekdays diariamente todos diario taglich quotidien quotidiennement chaque codziennie hergun 毎日 매일".split(
    " ",
  ),
);

const THROUGH = new Set("to through until ate a as au bis do hasta".split(" "));
const WEEK = /^(?:week|wk|semana|sem|semaine|woche|settimana|tydzien|hafta|週|주)$/u;
const CYCLE_DAY = /^(?:day|dia|jour|tag|giorno|dzien|gun|日|일)$/u;

const GAP = /^[\s,;&+/()]+/u;
const DASH = /^[-–—〜~]/u;
/** "2ª", and "2a" as it's typed on a phone, which isn't 2 a.m. */
const ORDINAL_DAY = /^(?<day>[2-6])(?:[ªº]|a(?!\.?\s?m|\p{L}))/iu;
const WORD = /^(?:\p{L}|\p{M}|-(?=\p{L}))+\.?|^./u;

const TIME =
  /^(?<hour>\d{1,2})(?:(?:[:.時시]\s?(?<minute>\d{2})?(?:分|분|min)?)|(?=\s*[ap]\.?\s?m)|(?!\d))(?:\s*(?<half>[ap])\.?\s?m\b\.?)?/iu;
/** "9h15", and "9 h 15" as French writes it. The 10 of "9 h, 10 h" and of "9h 10h" is the next hour. */
const HOUR_TIME =
  /^(?<hour>\d{1,2})\s?h(?!\p{L})(?:\s?(?<minute>\d{2})(?!\d|\s?h(?!\p{L}))(?:\s?min(?!\p{L}))?)?/iu;

/** "A" for 1, as schools name the days or weeks that take turns. */
export function toLetter(place: number): string {
  return String.fromCodePoint(FIRST_LETTER + place - 1).toUpperCase();
}

/** A weekday from Monday, 1, in its short form. */
export function nameWeekday({ day, language }: { day: number; language: string }): string {
  return new Intl.DateTimeFormat(language, { timeZone: "UTC", weekday: "short" }).format(
    A_MONDAY + (day - 1) * MS_PER_DAY,
  );
}

function nameDays(language: string): Map<string, number> {
  const names = [language, "en"].flatMap((locale) =>
    (["long", "short"] as const).flatMap((weekday) => {
      const format = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday });

      return WEEKDAYS.map((day) => {
        const name = normalizeString(format.format(A_MONDAY + (day - 1) * MS_PER_DAY));
        return [name.replaceAll(/[^\p{L}]/gu, ""), day] as const;
      });
    }),
  );

  // The person's own language wins where two share a short name.
  return new Map(names.toReversed());
}

/** "Mon", "Mondays" and "segunda-feira" are all told by how a day's name starts. */
function findDay({ names, word }: Pick<Place, "names"> & { word: string }): number | null {
  const exact = names.get(word);

  if (exact || word.length < SHORTEST_DAY) {
    return exact ?? null;
  }

  const days = new Set(
    [...names]
      .filter(([name]) => name.startsWith(word) || word.startsWith(name))
      .map(([, day]) => day),
  );

  const [only] = days;
  return days.size === 1 && only ? only : null;
}

function readDash({ rest }: Place): Found | null {
  return DASH.test(rest) ? { length: 1, token: { kind: "through" } } : null;
}

/** "2ª" is Monday where weekdays are counted from Sunday. */
function readOrdinalDay({ rest }: Place): Found | null {
  const day = ORDINAL_DAY.exec(rest)?.groups?.day;
  return day ? { length: 2, token: { day: Number(day) - 1, kind: "day" } } : null;
}

/** "Week 2" and "Day 3" are places in the cycle, not hours. */
function readSlotNumber({ last, rest }: Place): Found | null {
  const number = /^\d+/u.exec(rest)?.[0];

  return number && last === "week"
    ? { length: number.length, token: { kind: "slot", slot: Number(number) } }
    : null;
}

function toHours({
  half,
  typed,
  uses12Hours,
}: Pick<Place, "uses12Hours"> & { half: string | undefined; typed: number }): number {
  if (half === "a") {
    return typed === NOON ? 0 : typed;
  }

  // "At 1:30" in a school is after lunch, wherever clocks stop at 12.
  const isAfternoon = half === "p" || (uses12Hours && typed > 0 && typed < FIRST_MORNING_HOUR);
  return isAfternoon && typed < NOON ? typed + NOON : typed;
}

function readTime({ rest, uses12Hours }: Place): Found | null {
  const found = HOUR_TIME.exec(rest) ?? TIME.exec(rest);
  const { half, hour, minute = "0" } = found?.groups ?? {};

  if (!found || !hour) {
    return null;
  }

  const hours = toHours({ half: half?.toLowerCase(), typed: Number(hour), uses12Hours });

  return hours < HOURS_IN_A_DAY && Number(minute) < MINUTES_IN_AN_HOUR
    ? {
        length: found[0].length,
        token: { kind: "time", minutes: hours * MINUTES_IN_AN_HOUR + Number(minute) },
      }
    : null;
}

/** "B" alone is a day of the cycle or a week of it. "Lunes a viernes" and "a las 9" aren't day A. */
function readLetter({ cycle, last, typed }: Pick<Place, "cycle" | "last"> & { typed: string }) {
  const letter = /^[a-j]$/iu.test(typed)
    ? (typed.toLowerCase().codePointAt(0) ?? 0) - FIRST_LETTER + 1
    : 0;

  const most = cycle.by === "classDay" ? cycle.days : cycle.weeks;
  const isSaid = last === "week" || (most > 1 && typed === typed.toUpperCase());
  return letter > 0 && letter <= most && isSaid ? letter : null;
}

function readWord({ cycle, last, names, rest }: Place): Found {
  const typed = WORD.exec(rest)?.[0] ?? rest;
  const { length } = typed;
  const word = normalizeString(typed).replaceAll(/[^\p{L}]/gu, "");

  if (WEEK.test(word) || (cycle.by === "classDay" && CYCLE_DAY.test(word))) {
    return { length, token: { kind: "week" } };
  }

  const slot = readLetter({ cycle, last, typed });

  if (slot) {
    return { length, token: { kind: "slot", slot } };
  }

  const day = cycle.by === "week" ? findDay({ names, word }) : null;

  if (day) {
    return { length, token: { day, kind: "day" } };
  }

  if (EVERY_DAY.has(word)) {
    return { length, token: { kind: "every" } };
  }

  if (THROUGH.has(word) && (last === "day" || last === "time")) {
    return { length, token: { kind: "through" } };
  }

  return { length, token: JOINS.has(word) || !word ? null : { kind: "unread", text: typed } };
}

function readNext(place: Place): Found {
  return (
    readDash(place) ??
    readOrdinalDay(place) ??
    readSlotNumber(place) ??
    readTime(place) ??
    readWord(place)
  );
}

/** Days, places in the cycle and times, in the order they were typed. */
export function readHourTokens({
  cycle,
  language,
  text,
}: {
  cycle: Cycle;
  language: string;
  text: string;
}): HourToken[] {
  const names = nameDays(language);

  const { hour12 = false } = new Intl.DateTimeFormat(language, {
    hour: "numeric",
  }).resolvedOptions();

  const tokens: HourToken[] = [];

  for (let at = 0; at < text.length;) {
    const rest = text.slice(at);
    const gap = GAP.exec(rest)?.[0].length ?? 0;

    if (gap > 0) {
      at += gap;
    } else {
      const last = tokens.at(-1)?.kind;
      const { length, token } = readNext({ cycle, last, names, rest, uses12Hours: hour12 });

      if (last === "week" && token?.kind === "slot") {
        tokens.pop();
      }

      if (token) {
        tokens.push(token);
      }

      at += length;
    }
  }

  return tokens;
}
