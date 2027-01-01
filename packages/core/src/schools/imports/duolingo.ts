import { TTS_SUPPORTED_LANGUAGE_CODES } from "@zoonk/utils/languages";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type ListSheet } from "./read-list";

const english = new Intl.DisplayNames(["en"], { type: "language" });

const names = new Map(
  TTS_SUPPORTED_LANGUAGE_CODES.map((code) => [normalizeString(english.of(code) ?? code), code]),
);

const DEFAULT_MINUTES = 20;
const SHORT = 15;
const LONG = 25;
const WEEKS_A_MONTH = 4;
const WEEKS_A_YEAR = 52;
const goal = z.union([z.literal(10), z.literal(DEFAULT_MINUTES), z.literal(30)]);

export const importedLanguage = z.object({
  minutes: goal,
  suggestions: z.object({ month: goal, week: goal, year: goal }).optional(),
  name: z.string(),
  targetLanguage: z.enum(TTS_SUPPORTED_LANGUAGE_CODES).nullable(),
});
export type ImportedLanguage = z.infer<typeof importedLanguage>;

const MARKERS = ["total xp", "time spent learning", "username"];
const TIME = /^(?:(?<hours>\d+)h\s*)?(?<minutes>\d+)m$/iu;

function readTime(text: string) {
  const parts = TIME.exec(text)?.groups;
  return parts ? Number(parts.hours ?? 0) * 60 + Number(parts.minutes) : null;
}

function suggestions(times: number[], weeks: number) {
  const sorted = times.toSorted((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) / 2)];
  const high = sorted[Math.floor(sorted.length / 2)];

  if (low === undefined || high === undefined) {
    return { minutes: DEFAULT_MINUTES } as const;
  }

  const median = (low + high) / 2;

  if (weeks > 0) {
    return { minutes: suggest(median / weeks) };
  }

  return {
    minutes: DEFAULT_MINUTES,
    suggestions: {
      month: suggest(median / WEEKS_A_MONTH),
      week: suggest(median),
      year: suggest(median / WEEKS_A_YEAR),
    },
  } as const;
}

function suggest(middle: number): ImportedLanguage["minutes"] {
  if (middle < SHORT) {
    return 10;
  }

  return middle < LONG ? DEFAULT_MINUTES : 30;
}

function columns(sheet: ListSheet) {
  const [headings = []] = sheet.rows;
  const fields = headings.map((value) => normalizeString(value.trim()));
  const name = fields.indexOf("full name");
  const room = fields.indexOf("classroom");

  if (name === -1 || room === -1 || !MARKERS.some((marker) => fields.includes(marker))) {
    return null;
  }

  return {
    language: fields.indexOf("language"),
    name,
    room,
    time: fields.indexOf("time spent learning"),
  };
}

/** Discard the source columns before either the heading reader or the import record sees the list. */
export function readDuolingo(sheets: readonly ListSheet[], weeks: number) {
  const rooms = new Map<string, { languages: Set<string>; times: number[] }>();
  const rows = [["Full name", "Class"]];

  for (const sheet of sheets) {
    const at = columns(sheet);

    if (!at) {
      return null;
    }

    sheet.rows.slice(1).forEach((row) => {
      const name = row[at.name]?.trim() ?? "";
      const room = row[at.room]?.trim() ?? "";

      if (!room && !name) {
        return;
      }

      const entry = rooms.get(room) ?? { languages: new Set<string>(), times: [] as number[] };
      const language = normalizeString(row[at.language]?.trim() ?? "");

      if (language) {
        entry.languages.add(language);
      }

      const time = readTime(row[at.time]?.trim() ?? "");

      if (time !== null) {
        entry.times.push(time);
      }

      rooms.set(room, entry);
      const invalid = !name || name === room || !/[\p{L}]/u.test(name) || name.includes("@");
      rows.push([invalid ? "?" : name, room]);
    });
  }

  const classes: ImportedLanguage[] = [...rooms].map(([name, { languages, times }]) => {
    const [only] = languages;

    return {
      ...suggestions(times, weeks),
      name,
      targetLanguage: only && languages.size === 1 ? (names.get(only) ?? null) : null,
    };
  });

  return { classes, sheets: [{ name: null, rows }] };
}

const AMBIGUOUS = new Set([
  "language",
  "idioma",
  "langue",
  "sprache",
  "lingua",
  "jezyk",
  "dil",
  "言語",
  "언어",
]);
export function unclearLanguage(heading: string) {
  return AMBIGUOUS.has(normalizeString(heading.trim()));
}
