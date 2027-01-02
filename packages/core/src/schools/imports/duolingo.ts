import { TTS_SUPPORTED_LANGUAGE_CODES } from "@zoonk/utils/languages";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { findLanguage } from "../people/read-language";
import { type ListSheet } from "./read-list";

const english = new Intl.DisplayNames(["en"], { type: "language" });

const byName = new Map(
  TTS_SUPPORTED_LANGUAGE_CODES.map((code) => [normalizeString(english.of(code) ?? code), code]),
);

/** All we keep of a line: who, in which class, learning what. */
export const duolingoRow = z.strictObject({
  /** The first line with this line's account, which only one student has. */
  account: z.int(),
  /** In the report's own words, and empty when it doesn't say. */
  language: z.string(),
  /** Where it is in its own file. */
  line: z.int(),
  name: z.string(),
  room: z.string(),
});
export type DuolingoRow = z.infer<typeof duolingoRow>;

/** A report's line in the order it was read, which never changes. An answer about it calls it this. */
export const toRowId = (index: number) => `duolingo.${index}`;

const MARKERS = ["total xp", "time spent learning", "username"];

function readColumns(sheet: ListSheet) {
  const [headings = []] = sheet.rows;
  const fields = headings.map((value) => normalizeString(value.trim()));
  const name = fields.indexOf("full name");
  const room = fields.indexOf("classroom");

  return name === -1 || room === -1 || !MARKERS.some((marker) => fields.includes(marker))
    ? null
    : { account: fields.indexOf("username"), language: fields.indexOf("language"), name, room };
}

/**
 * Duolingo for Schools' own reports, by their columns: nothing in them is guessed. Null for any other list. What's
 * there besides is gone before the list is kept.
 */
export function readDuolingo(sheets: readonly ListSheet[]): DuolingoRow[] | null {
  const accounts = new Map<string, number>();
  const lines: DuolingoRow[] = [];

  for (const sheet of sheets) {
    const at = readColumns(sheet);

    if (!at) {
      return null;
    }

    sheet.rows.forEach((row, index) => {
      const read = (column: number) => row[column]?.trim() ?? "";
      const [name, room] = [read(at.name), read(at.room)];

      if (index === 0 || (!name && !room)) {
        return;
      }

      const account = read(at.account);
      const first = accounts.get(account) ?? lines.length;

      if (account) {
        accounts.set(account, first);
      }

      lines.push({
        account: first,
        language: read(at.language),
        line: index + 1,
        // An address is never a name, and we keep none of them. Nor is the class's own name.
        name: name.includes("@") || name === room ? "" : name,
        room,
      });
    });
  }

  return lines;
}

/** An account's name is often made up: "Sofia07" is for a person to read. */
export function isName({ name }: DuolingoRow): boolean {
  return /\p{L}/u.test(name) && !/[\d_]/u.test(name);
}

function readTarget(language: string): string | null {
  // "Norwegian (Bokmål)" is its Norwegian.
  const name = language.replace(/\s*\(.*\)$/u, "");
  const code = byName.get(normalizeString(name)) ?? findLanguage([name]);
  return TTS_SUPPORTED_LANGUAGE_CODES.find((supported) => supported === code) ?? null;
}

const toKey = ({ language }: DuolingoRow) => normalizeString(language);

export type DuolingoClass = {
  name: string;
  /** The class it's in the report as. */
  room: string;
  rows: DuolingoRow[];
  targetLanguage: string | null;
};

/**
 * `Classroom` is the class, as it's written. The few in it who learn another language are a small class beside it. A
 * class the school has keeps its own language, however many learn another by now.
 */
export function listDuolingoClasses({
  learnedIn,
  rows,
}: {
  /** What a class the school has learns already, by its name. */
  learnedIn: ReadonlyMap<string, readonly string[]>;
  rows: readonly DuolingoRow[];
}): DuolingoClass[] {
  return [...Map.groupBy(rows, ({ room }) => room)].flatMap(([room, everyone]) => {
    const isItsOwn = (key: string) => learnedIn.get(room)?.includes(readTarget(key) ?? "") ?? false;

    const [main, ...others] = [
      ...Map.groupBy(
        everyone.filter(({ language }) => language),
        toKey,
      ),
    ].toSorted(
      ([key, one], [otherKey, other]) =>
        Number(isItsOwn(otherKey)) - Number(isItsOwn(key)) ||
        other.length - one.length ||
        key.localeCompare(otherKey),
    );

    const elsewhere = new Set(others.map(([key]) => key));

    return [
      {
        name: room,
        room,
        rows: everyone.filter((row) => !elsewhere.has(toKey(row))),
        targetLanguage: main ? readTarget(main[0]) : null,
      },
      ...others.map(([key, some]) => ({
        name: `${room} · ${some[0]?.language ?? key}`,
        room,
        rows: some,
        targetLanguage: readTarget(key),
      })),
    ];
  });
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
