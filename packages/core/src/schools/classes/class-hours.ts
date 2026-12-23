import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { type z } from "zod";
import { type classMeetsSchema } from "../day/class-meets";
import { type Cycle } from "../places/place-schema";
import { type HourToken, nameWeekday, readHourTokens, toLetter } from "./hour-tokens";

type ClassMeets = z.output<typeof classMeetsSchema>;

export type ReadHours = {
  meets: ClassMeets;
  /** What was typed and means no day or time here, in the person's own words. */
  unread: string[];
};

const DEFAULT_MINUTES = 50;
const MINUTES_IN_AN_HOUR = 60;
const MINUTES_IN_A_DAY = 1440;
const HALF_A_DAY = 720;
const SCHOOL_WEEK: readonly number[] = Array.from({ length: 5 }, (_, index) => index + 1);

function toClock(minutes: number): string {
  const [hour, minute] = [Math.floor(minutes / MINUTES_IN_AN_HOUR), minutes % MINUTES_IN_AN_HOUR];
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

type Group = { days: number[]; slots: number[]; times: { ends: number | null; starts: number }[] };

function emptyGroup(): Group {
  return { days: [], slots: [], times: [] };
}

/** "7:00–7:50 PM" says PM once for both ends, and no class lasts half a day. */
function toRange({ ends, starts }: { ends: number; starts: number }) {
  return { ends, starts: ends - starts > HALF_A_DAY ? starts + HALF_A_DAY : starts };
}

/** Days and then the times they share: "Mon and Wed at 9, Fri at 10" is two groups. */
function groupTokens(tokens: readonly HourToken[]): Group[] {
  return tokens.reduce<Group[]>((groups, token, index) => {
    const last = groups.at(-1) ?? emptyGroup();
    const before = groups.slice(0, -1);
    const isRange = tokens[index - 1]?.kind === "through";

    if (token.kind === "time") {
      const open = last.times.at(-1);

      return isRange && open?.ends === null
        ? [
            ...before,
            {
              ...last,
              times: [
                ...last.times.slice(0, -1),
                toRange({ ends: token.minutes, starts: open.starts }),
              ],
            },
          ]
        : [...before, { ...last, times: [...last.times, { ends: null, starts: token.minutes }] }];
    }

    if (token.kind !== "day" && token.kind !== "slot" && token.kind !== "every") {
      return groups.length > 0 ? groups : [last];
    }

    const [kept, group] = last.times.length > 0 ? [groups, emptyGroup()] : [before, last];

    if (token.kind === "slot") {
      return [...kept, { ...group, slots: [...group.slots, token.slot] }];
    }

    if (token.kind === "every") {
      return [...kept, { ...group, days: [...SCHOOL_WEEK] }];
    }

    const from = group.days.at(-1);

    const days =
      isRange && from !== undefined && from < token.day
        ? Array.from({ length: token.day - from }, (_, step) => from + step + 1)
        : [token.day];

    return [...kept, { ...group, days: [...group.days, ...days] }];
  }, []);
}

/** The days of the cycle a group names. With two weeks and none said, it's both. */
function toCycleDays({ cycle, group }: { cycle: Cycle; group: Group }): number[] {
  if (cycle.by === "classDay") {
    return group.slots.filter((slot) => slot <= cycle.days);
  }

  const every = Array.from({ length: cycle.weeks }, (_, week) => week + 1);
  const weeks = group.slots.length > 0 ? group.slots.filter((slot) => slot <= cycle.weeks) : every;
  return weeks.flatMap((week) => group.days.map((day) => (week - 1) * DAYS_PER_WEEK + day));
}

/**
 * Hours as a school says them: "Mon and Wed at 9:00", "seg e qua 7h30–8h20; sex 10h", "A 9:00, B 10:15",
 * "Week 1 Mon 9:00, week 2 Tue 9:00". Without an end, a class lasts as long as the ones already there.
 */
export function readHours({
  cycle,
  language,
  minutes = DEFAULT_MINUTES,
  text,
}: {
  cycle: Cycle;
  language: string;
  minutes?: number;
  text: string;
}): ReadHours {
  const tokens = readHourTokens({ cycle, language, text });
  const groups = groupTokens(tokens);

  const read = groups.flatMap((group) =>
    toCycleDays({ cycle, group }).flatMap((day) =>
      group.times
        .map(({ ends, starts }) => ({ day, ends: ends ?? starts + minutes, starts }))
        .filter(({ ends, starts }) => ends > starts && ends < MINUTES_IN_A_DAY),
    ),
  );

  const unique = new Map(read.map((time) => [`${time.day} ${time.starts}`, time]));

  const isWhole = groups.every(
    (group) => group.times.length > 0 && toCycleDays({ cycle, group }).length > 0,
  );

  const unread = tokens.flatMap((token) => (token.kind === "unread" ? [token.text] : []));

  return {
    meets: [...unique.values()]
      .toSorted((a, b) => a.day - b.day || a.starts - b.starts)
      .map(({ day, ends, starts }) => ({ day, ends: toClock(ends), starts: toClock(starts) })),
    unread: unread.length === 0 && !isWhole && text.trim() ? [text.trim()] : unread,
  };
}

/** How long this class's lessons already are, for the next one typed without an end. */
export function getUsualMinutes(meets: ClassMeets): number {
  const [last] = meets.toReversed();

  if (!last) {
    return DEFAULT_MINUTES;
  }

  const [starts = 0, ends = 0] = [last.starts, last.ends].map((time) => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return hour * MINUTES_IN_AN_HOUR + minute;
  });

  return ends - starts;
}

const isEnglish = (language: string) => language.split("-", 1)[0] === "en";

/** English says 1:30 PM. Everywhere else a day's hours are written up to 24, which every reader knows. */
function writeTime({ language, time }: { language: string; time: string }): string {
  return isEnglish(language) ? formatTimeOfDay({ locale: language, time }) : time;
}

function writeDay({
  cycle,
  day,
  language,
}: {
  cycle: Cycle;
  day: number;
  language: string;
}): string {
  if (cycle.by === "classDay") {
    return toLetter(day);
  }

  const name = nameWeekday({ day: ((day - 1) % DAYS_PER_WEEK) + 1, language });
  return cycle.weeks > 1 ? `${name} ${toLetter(Math.ceil(day / DAYS_PER_WEEK))}` : name;
}

/** "9:00–9:50 AM", with what both ends share said once. */
function writeRange({
  ends,
  language,
  starts,
}: {
  ends: string;
  language: string;
  starts: string;
}): string {
  const [from, to] = [starts, ends].map((time) => writeTime({ language, time }));
  return `${from}–${to}`.replace(/\s(?<half>[AP]M)–(?<to>\S+)\s\k<half>$/u, "–$<to> $<half>");
}

/** Hours back as they're typed, so what a person edits is what `readHours` reads: "Mon, Wed 9:00–9:50 AM". */
export function writeHours({
  cycle,
  language,
  meets,
}: {
  cycle: Cycle;
  language: string;
  meets: ClassMeets;
}): string {
  const alike = Map.groupBy(meets, ({ ends, starts }) => `${starts} ${ends}`);

  return [...alike.values()]
    .flatMap((group) => {
      const [first] = group;
      const days = group.map(({ day }) => writeDay({ cycle, day, language }));

      return first
        ? [`${days.join(", ")} ${writeRange({ ends: first.ends, language, starts: first.starts })}`]
        : [];
    })
    .join("; ");
}

/** Whether two subjects meet at one time on some day of the cycle. */
export function overlap(a: ClassMeets, b: ClassMeets): boolean {
  return a.some((one) =>
    b.some((two) => one.day === two.day && one.starts < two.ends && two.starts < one.ends),
  );
}
