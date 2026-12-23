import { normalizeString } from "@zoonk/utils/string";
import { type Stage } from "../../places/place-schema";
import { type CurriculumItem } from "../curriculum";

type Column = "code" | "grade" | "parent" | "subject" | "text";

type SheetProblem = { problem: "no-text" | "unknown-grade"; row: number; value: string };

type GradeName = {
  key: string;
  names: string[];
  number: number | null;
  order: number;
  words: Set<string>;
};

const RANGE = /\s*(?:–|-|\ba\b|\bà\b|\bao\b|\bal\b|\bbis\b|\bto\b)\s*/u;
const LIST = /\s*(?:[,;/&]|\be\b|\by\b|\band\b|\bet\b|\bund\b)\s*/u;
const ORDINAL = /(?<=\d)\s*(?:[ºª°.]|(?:a|eme|er|nd|o|rd|st|th)\b)/gu;

function readName(name: string): { number: number | null; words: string[] } {
  const plain = normalizeString(name).replaceAll(ORDINAL, " ");
  const number = /\d+/u.exec(plain)?.[0];
  return { number: number ? Number(number) : null, words: plain.match(/\p{L}+/gu) ?? [] };
}

function listGradeNames(stages: Stage[]): GradeName[] {
  return stages
    .flatMap(({ grades }) => grades)
    .map(({ key, name, short }, order) => ({
      key,
      names: [key, short, ...Object.values(name)].map((text) => normalizeString(text)),
      number: readName(short).number,
      order,
      words: new Set(Object.values(name).flatMap((text) => readName(text).words)),
    }));
}

/** "5th grade" is grade 5, and "2ª série do EM" is nobody's until the school says whose. */
function findGrade({ grades, typed }: { grades: GradeName[]; typed: string }): GradeName | null {
  const name = normalizeString(typed);
  const { number, words } = readName(typed);

  return (
    grades.find(({ names }) => names.includes(name)) ??
    grades.find(
      (grade) =>
        number !== null && grade.number === number && words.every((word) => grade.words.has(word)),
    ) ??
    null
  );
}

/** "6", "6º ano", "K-2" and "6, 7 e 8" as the place's grade keys; null when one isn't a grade here. */
function readGrades({ grades, typed }: { grades: GradeName[]; typed: string }): string[] | null {
  const whole = findGrade({ grades, typed });

  if (whole) {
    return [whole.key];
  }

  const parts = typed
    .toLowerCase()
    .split(LIST)
    .map((part) => {
      const [first, last] = part.split(RANGE).map((end) => findGrade({ grades, typed: end }));

      return first && last !== null
        ? grades.filter(({ order }) => order >= first.order && order <= (last ?? first).order)
        : [];
    });

  return parts.some((part) => part.length === 0) ? null : parts.flat().map(({ key }) => key);
}

/**
 * A school's own list. Text and grade are needed; code, subject and heading aren't. Rows that can't
 * be read come back for the school to fix, never guessed.
 */
export function readCurriculumSheet({
  columns,
  rows,
  stages,
  subjects,
}: {
  columns: Partial<Record<Column, number>> & { grade: number; text: number };
  rows: string[][];
  stages: Stage[];
  subjects: { key: string; name: Record<string, string> }[];
}): { items: CurriculumItem[]; problems: SheetProblem[] } {
  const grades = listGradeNames(stages);

  const known = new Map(
    subjects.flatMap(({ key, name }) =>
      [key, ...Object.values(name)].map((word) => [normalizeString(word), key] as const),
    ),
  );

  const read = rows.flatMap((cells, index) => {
    const get = (column: Column) => cells[columns[column] ?? -1]?.trim() ?? "";
    return cells.some((cell) => cell.trim()) ? [{ get, row: index + 1 }] : [];
  });

  const results = read.map(({ get, row }) => ({
    found: readGrades({ grades, typed: get("grade") }),
    get,
    row,
    text: get("text"),
  }));

  const good = results.flatMap(({ found, get, row, text }) =>
    text && found ? [{ found, get, row, text }] : [],
  );

  const problems = results.flatMap(({ found, get, row, text }): SheetProblem[] => {
    if (!text) {
      return [{ problem: "no-text", row, value: "" }];
    }

    return found ? [] : [{ problem: "unknown-grade", row, value: get("grade") }];
  });

  const headings = [...new Set(good.map(({ get }) => get("parent")).filter(Boolean))];
  const headingId = (name: string) => `heading-${headings.indexOf(name) + 1}`;
  const shared = { otherCodes: [], replacedBy: null, shortTitle: null };

  const items = good.map(({ found, get, row, text }) => ({
    ...shared,
    code: get("code") || null,
    grades: found,
    id: `row-${row}`,
    kind: "item",
    order: headings.length + row,
    parent: get("parent") ? headingId(get("parent")) : null,
    subjects: [known.get(normalizeString(get("subject")))].filter((key) => key !== undefined),
    teachable: true,
    text,
  }));

  return {
    items: [
      ...headings.map((name, order) => {
        const children = items.filter(({ parent }) => parent === headingId(name));

        return {
          ...shared,
          code: null,
          grades: [...new Set(children.flatMap((child) => child.grades))],
          id: headingId(name),
          kind: "heading",
          order,
          parent: null,
          subjects: [...new Set(children.flatMap((child) => child.subjects))],
          teachable: false,
          text: name,
        };
      }),
      ...items,
    ],
    problems,
  };
}
