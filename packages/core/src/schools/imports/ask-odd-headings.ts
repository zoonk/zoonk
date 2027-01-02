import "server-only";
import { matchListColumns } from "@zoonk/ai/tasks/schools/match-list-columns";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { normalizeString } from "@zoonk/utils/string";
import { askAboutContent } from "../ai/ask-about-content";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type ListTable, findTables } from "./find-tables";
import { type ListSheet } from "./read-list";
import { type ChosenColumns } from "./understand-list";

const MOST_HEADINGS = 30;
const LONGEST_HEADING = 60;
const SAMPLES = 3;
const LONGEST_SAMPLE = 30;

function toWords(text: string): string[] {
  return normalizeString(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1);
}

/** "Ana Lima" is "Aaa Aaaa" and "6A" is "0A": what it looks like, and nothing of whose it is. */
function toShape(value: string): string {
  return value
    .slice(0, LONGEST_SAMPLE)
    .replaceAll(/\p{Lu}/gu, "A")
    .replaceAll(/(?!A)[\p{L}\p{M}]/gu, "a")
    .replaceAll(/\p{N}/gu, "0");
}

type OddHeading = { heading: string; shapes: string[] };

/**
 * The headings of one table nobody could place. A table without a heading we know may have a person where
 * a heading should be, and a word that's also in the names may be somebody's, so neither is ever sent.
 */
function listOddHeadings({ columns, rows }: ListTable): OddHeading[] {
  const names = columns.filter(({ meaning }) => meaning?.what.toLowerCase().includes("name"));

  if (names.length === 0) {
    return [];
  }

  const people = new Set(
    names.flatMap(({ index }) => rows.flatMap(({ cells }) => toWords(cells[index] ?? ""))),
  );

  return columns.flatMap(({ heading, index, meaning }) => {
    const values = [...new Set(rows.map(({ cells }) => cells[index] ?? "").filter(Boolean))];

    const isSafe =
      heading.length <= LONGEST_HEADING &&
      !/\d{3}|@/u.test(heading) &&
      !toWords(heading).some((word) => people.has(word));

    return heading && !meaning && values.length > 0 && isSafe
      ? [{ heading, shapes: values.slice(0, SAMPLES).map((value) => toShape(value)) }]
      : [];
  });
}

/** What a model says the odd headings mean. None, and those columns stay out, when it can't be asked. */
export async function askOddHeadings({
  place,
  schoolId,
  sheets,
  userId,
}: {
  place: Place;
  schoolId: string;
  sheets: ListSheet[];
  userId: string;
}): Promise<ChosenColumns> {
  const tables = findTables({ grades: listGradeNames(place.stages), sheets });

  const odd = [
    ...new Map(
      tables.flatMap((table) => listOddHeadings(table)).map((one) => [one.heading, one]),
    ).values(),
  ].slice(0, MOST_HEADINGS);

  if (odd.length === 0) {
    return {};
  }

  const known = tables.flatMap(({ columns }) =>
    columns.filter(({ meaning }) => meaning).map(({ heading }) => heading),
  );

  const { data: result, error } = await safeAsync(() =>
    askAboutContent({
      ask: () =>
        matchListColumns({
          analytics: { contentScope: "personal", distinctId: userId },
          headings: odd,
          known: [...new Set(known)],
        }),
      schoolId,
    }),
  );

  if (error) {
    logWarning("A list's odd headings stay out, since the model couldn't be asked", error.name);
    return {};
  }

  return Object.fromEntries(
    (result?.data.columns ?? []).flatMap(({ heading, nth, of, what }) => {
      const asked = odd[heading];
      return asked && what ? [[asked.heading, { nth: Math.max(1, nth), of, what }] as const] : [];
    }),
  );
}
