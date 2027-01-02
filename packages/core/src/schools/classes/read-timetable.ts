import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { toClock, toMinutes } from "../day/clock-time";
import { type Cycle } from "../places/place-schema";
import { type Bell, type TimetableRow, getNextBell } from "./class-timetable";
import { readHourTokens } from "./hour-tokens";

type Subject = { id: string; name: string };
type Told = { cycle: Cycle; language: string };

export type ReadTimetable = {
  rows: TimetableRow[];
  /** What a cell said and is no subject of this class, in the person's own words. */
  unread: string[];
};

/** "Ed." for "Educação". A word this alike is the same one, as "Religião" and "Religioso" are. */
const ALIKE = 5;
const MOST_ENDING = 2;
/** "de", "da", "e", "of", "y": between a name's words, and never typed when it's cut short. */
const SHORTEST_WORD = 3;
/** "Matemática - Ana", "Matemática (Ana)" and a second line under it: the subject comes first. */
const AFTER_SUBJECT = /\n|\s[-–—]\s|[(/:|]/u;
/** "7:30" and "7h30", and not the 1 of "1ª aula" or "1時間目". */
const SAYS_TIME = /\d\s?(?:[:.h시]|時(?!間))/iu;
const FEWEST_DAYS = 2;
/** Written across the week as one cell, a break comes out as a single word, and is shorter than any lesson. */
const LONGEST_BREAK_MINUTES = 30;
/** A title or two may come before the row that names the days. */
const MOST_LINES_BEFORE = 4;

function toWords(text: string): string[] {
  return normalizeString(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function countAlike(a: string, b: string): number {
  let at = 0;

  while (at < a.length && a.charAt(at) === b.charAt(at)) {
    at += 1;
  }

  return at;
}

function isSameWord(typed: string, word: string): boolean {
  return (
    word.startsWith(typed) ||
    (typed.startsWith(word) && typed.length - word.length <= MOST_ENDING) ||
    countAlike(typed, word) >= ALIKE
  );
}

/** "Ed. Física", "Port." and "EF" are told by the words of the name, in their order. */
function isShortFor(typed: readonly string[], name: readonly string[]): boolean {
  const initials = name
    .filter((word) => word.length >= SHORTEST_WORD)
    .map((word) => word.charAt(0))
    .join("");

  if (typed.length === 1 && initials.length > 1 && typed[0] === initials) {
    return true;
  }

  const rest = typed.reduce<readonly string[] | null>((left, word) => {
    const at = left?.findIndex((one) => isSameWord(word, one)) ?? -1;
    return left && at >= 0 ? left.slice(at + 1) : null;
  }, name);

  return rest !== null;
}

function findSubject(text: string, subjects: readonly Subject[]): Subject | null {
  const typed = toWords(text);
  const named = subjects.map((subject) => ({ subject, words: toWords(subject.name) }));
  const exact = named.find(({ words }) => words.join(" ") === typed.join(" "));

  if (exact) {
    return exact.subject;
  }

  const alike = named.filter(({ words }) => isShortFor(typed, words));
  const first = alike.filter(({ words }) => words[0]?.startsWith(typed[0] ?? " "));
  const [only, another] = first.length === 1 ? first : alike;
  return only && !another ? only.subject : null;
}

/** The subject a cell says, whatever else is in it. Null for one it doesn't say. */
function readCell(cell: string, subjects: readonly Subject[]): Subject | null {
  const [before = ""] = cell.split(AFTER_SUBJECT);
  return findSubject(cell, subjects) ?? findSubject(before, subjects);
}

/** The one day a cell names, as "2ª feira" does. */
function readDay(cell: string, told: Told): number | null {
  const [day, another] = readHourTokens({ ...told, text: cell }).flatMap((token) => {
    if (token.kind === "slot" && told.cycle.by === "classDay") {
      return [token.slot];
    }

    return token.kind === "day" ? [token.day] : [];
  });

  return day && !another ? day : null;
}

/** What a table's first cell says of its row's time: when it starts, and when it ends if it does. */
function readBell({ cell, minutes, told }: { cell: string; minutes: number; told: Told }) {
  if (!SAYS_TIME.test(cell)) {
    return null;
  }

  const [starts, ends] = readHourTokens({ ...told, text: cell }).flatMap((token) =>
    token.kind === "time" ? [token.minutes] : [],
  );

  return starts === undefined
    ? null
    : { ends: toClock(ends && ends > starts ? ends : starts + minutes), starts: toClock(starts) };
}

/** Cells as a spreadsheet copies them, where a cell of two lines comes between quotes. */
function toCells(text: string): string[][] {
  const lines = text
    .replaceAll(/"(?<inside>(?:[^"]|"")*)"/gu, (_, inside: string) =>
      inside.replaceAll('""', '"').replaceAll(/\r?\n/gu, " - "),
    )
    .split(/\r?\n/u);

  return lines
    .map((line) => line.split("\t").map((cell) => cell.trim()))
    .filter((cells) => cells.some(Boolean));
}

function turn(cells: readonly string[][]): string[][] {
  const width = Math.max(0, ...cells.map((line) => line.length));
  return Array.from({ length: width }, (_, column) => cells.map((line) => line[column] ?? ""));
}

/** Which day each column is, by the row that names them. */
function findDays(cells: readonly string[][], told: Told) {
  const lines = cells.slice(0, MOST_LINES_BEFORE).map((line) => ({
    days: line.flatMap((cell, column) => {
      const day = cell ? readDay(cell, told) : null;
      return day ? [{ column, day }] : [];
    }),
    said: line.filter(Boolean).length,
  }));

  // Its corner may say something else. "Química" starts like a day, so a line of subjects isn't one of days.
  const at = lines.findIndex(
    ({ days, said }) =>
      days.length >= FEWEST_DAYS &&
      days.length >= said - 1 &&
      new Set(days.map(({ day }) => day)).size === days.length,
  );

  return at === -1 ? null : { at, days: lines[at]?.days ?? [] };
}

/** How long a row's own first cell says it lasts. Null when it doesn't. */
function readLength(head: readonly string[], told: Told): number | null {
  const [starts, ends] = readHourTokens({ ...told, text: head.join(" ") }).flatMap((token) =>
    token.kind === "time" ? [token.minutes] : [],
  );

  return starts !== undefined && ends !== undefined && ends > starts ? ends - starts : null;
}

/**
 * A break says one thing on several days, and it's no subject. Said on one day it's more likely a lesson this class
 * doesn't have here, and a row with a number is always a lesson: left out, every one after it would come too early.
 */
function isBreak({
  head,
  said,
  subjects,
  told,
}: {
  /** What the row says before its first day. */
  head: readonly string[];
  said: readonly string[];
  subjects: readonly Subject[];
  told: Told;
}): boolean {
  if (head.some((cell) => /\d/u.test(cell) && !SAYS_TIME.test(cell))) {
    return false;
  }

  const words = new Set(said.map((cell) => toWords(cell).join(" ")));
  const isNoSubject = said.every((cell) => readCell(cell, subjects) === null);
  const length = said.length === 1 ? readLength(head, told) : 0;
  return isNoSubject && words.size <= 1 && length !== null && length <= LONGEST_BREAK_MINUTES;
}

/**
 * A class's week as a school keeps it in a spreadsheet, copied whole: the days across and the times down, or the
 * other way round. Null for something that names no days.
 */
export function readTimetable({
  bells,
  cycle,
  language,
  subjects,
  text,
  week,
}: Told & {
  /** The times the table on the screen has, for one that numbers its lessons instead. */
  bells: readonly Bell[];
  subjects: readonly Subject[];
  text: string;
  /** Which of the cycle's weeks it's for, from 1. */
  week: number;
}): ReadTimetable | null {
  const told = { cycle, language };
  const typed = toCells(text);
  const found = findDays(typed, told);
  const cells = found ? typed : turn(typed);
  const { at, days } = found ?? findDays(cells, told) ?? {};

  if (at === undefined || !days) {
    return null;
  }

  const unread = new Set<string>();
  const firstColumn = days[0]?.column;
  const before = cycle.by === "week" ? (week - 1) * DAYS_PER_WEEK : 0;

  const lines = cells.slice(at + 1).filter((line) => {
    const said = days.flatMap(({ column }) => line[column] || []);
    return !isBreak({ head: line.slice(0, firstColumn), said, subjects, told });
  });

  const rows: TimetableRow[] = [];

  for (const line of lines) {
    const next = bells[rows.length] ?? getNextBell(rows);
    const minutes = toMinutes(next.ends) - toMinutes(next.starts);

    const time = line
      .slice(0, firstColumn)
      .map((cell) => readBell({ cell, minutes, told }))
      .find((bell) => bell !== null);

    const has = days.flatMap(({ column, day }) => {
      const cell = line[column];
      const subject = cell ? readCell(cell, subjects) : null;

      if (cell && !subject) {
        unread.add(cell);
      }

      return subject ? [[before + day, subject.id] as const] : [];
    });

    rows.push({ ...(time ?? next), subjects: Object.fromEntries(has) });
  }

  return { rows, unread: [...unread] };
}
