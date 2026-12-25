import { getWeekday } from "@zoonk/utils/calendar-day";
import { type AttendanceStanding } from "../places/attendance";
import { type Scale } from "../places/place-schema";
import { type MarkedScale, getPassMark, isMarked, passes, toShare } from "../places/scale-values";

/** The same weekday, for two months: a pattern somebody can ask about, and never one bad week. */
const WEEKDAYS_SEEN = 9;
const WEEKDAYS_AWAY = 6;
/** Away most of the last month, whatever the day. */
const DAYS_SEEN = 20;
const DAYS_AWAY = 8;
export const FEWEST_DAYS_AWAY = Math.min(WEEKDAYS_AWAY, DAYS_AWAY);
/**
 * A fall of a fifth of the whole scale, over two terms, in two subjects, with one of them now under the line to
 * pass. Any less and the week a term closes brings a hundred names, which is a list nobody uses.
 */
const FALL = 0.2;
const TERMS_TO_FALL = 3;
const SUBJECTS_TO_FALL = 2;
const NOT_HANDED_IN = 4;

/** One day attendance was taken with this student in it. */
export type SeenDay = { day: string; isAway: boolean };

/** What was seen, as numbers a person can check on the student's own page. Never a score. */
export type Seen =
  | { away: number; is: "awayOften"; of: number }
  | { away: number; is: "awayWeekday"; of: number; weekday: number }
  | { falls: { from: number; subjectKey: string; to: number }[]; is: "marksFell" }
  | { count: number; is: "notHandedIn" }
  | { is: "nearMinimum"; least: number; missed: number; standing: "below" | "close" | "plan" };

export type Rule = Seen["is"];

function countAway(days: readonly SeenDay[]): number {
  return days.filter(({ isAway }) => isAway).length;
}

/**
 * Away on six of the last nine of one weekday. Away on that many of two weekdays isn't about the day anymore,
 * so it's said as days.
 */
export function noticeAway(days: readonly SeenDay[]): Seen | null {
  const sorted = days.toSorted((a, b) => b.day.localeCompare(a.day));

  const often = [...Map.groupBy(sorted, ({ day }) => getWeekday(day))].flatMap(([weekday, own]) => {
    const last = own.slice(0, WEEKDAYS_SEEN);
    const away = countAway(last);
    return away >= WEEKDAYS_AWAY ? [{ away, of: last.length, weekday }] : [];
  });

  const [first] = often;
  const lately = sorted.slice(0, DAYS_SEEN);
  const away = countAway(lately);

  if (often.length > 1 || away >= DAYS_AWAY) {
    return { away, is: "awayOften", of: lately.length };
  }

  return first ? { ...first, is: "awayWeekday" } : null;
}

/** The last closed marks, when each is worse than the one before and together they fell enough. */
function findFall({
  needed,
  scale,
  values,
}: {
  needed: number;
  scale: MarkedScale;
  values: readonly (number | null)[];
}): { from: number; to: number } | null {
  const last = values.filter((value) => value !== null).slice(-needed);
  const shares = last.map((value) => toShare({ scale, value }));
  const [from] = last;
  const to = last.at(-1);

  const isDown = shares.every((share, index) => index === 0 || share < (shares[index - 1] ?? 0));
  const fall = (shares[0] ?? 0) - (shares.at(-1) ?? 0);

  // How a computer adds never decides.
  return last.length === needed &&
    from !== undefined &&
    to !== undefined &&
    isDown &&
    fall >= FALL - Number.EPSILON
    ? { from, to }
    : null;
}

/**
 * Down two terms in a row. A place with two terms a year has no three to compare, so there one fall that big is
 * what's seen, and a class with one subject has only that one.
 */
export function noticeFalls({
  scale,
  subjects,
  termsInYear,
}: {
  scale: Scale | null;
  /** Each subject's closed terms, first to last. A term with no mark is null. */
  subjects: readonly { key: string; values: readonly (number | null)[] }[];
  termsInYear: number;
}): Seen | null {
  const needed = Math.min(TERMS_TO_FALL, termsInYear);

  if (!isMarked(scale) || needed < 2) {
    return null;
  }

  const falls = subjects.flatMap(({ key, values }) => {
    const fall = findFall({ needed, scale, values });
    return fall ? [{ ...fall, subjectKey: key }] : [];
  });

  const isEnough = falls.length > 0 && falls.length >= Math.min(SUBJECTS_TO_FALL, subjects.length);
  const hasNoLine = getPassMark(scale) === null;
  const isUnder = hasNoLine || falls.some(({ to }) => !passes({ scale, value: to }));
  return isEnough && isUnder ? { falls, is: "marksFell" } : null;
}

/** Work that was due and never came, in any subject. */
export function noticeNotHandedIn(count: number): Seen | null {
  return count >= NOT_HANDED_IN ? { count, is: "notHandedIn" } : null;
}

/** Near or past what the place's law lets a student miss, where it has such a line. */
export function noticeMinimum({
  missed,
  standing: { least, status },
}: {
  missed: number;
  standing: AttendanceStanding;
}): Seen | null {
  return status === "fine" || least === null
    ? null
    : { is: "nearMinimum", least, missed, standing: status };
}

const WORSE = { below: 3, close: 1, plan: 2 } as const;

/** The law's line is passed once: only getting worse is news. */
export function isWorse(seen: Seen, before: readonly Seen[]): boolean {
  const last = before.find((one) => one.is === "nearMinimum");

  return (
    seen.is !== "nearMinimum" ||
    last?.is !== "nearMinimum" ||
    WORSE[seen.standing] > WORSE[last.standing]
  );
}
