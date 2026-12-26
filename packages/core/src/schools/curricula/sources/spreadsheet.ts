import { normalizeString } from "@zoonk/utils/string";
import { type Stage } from "../../places/place-schema";
import { listGradeNames, readGrades } from "../../places/read-grades";
import { type CurriculumItem } from "../curriculum";

type Column = "code" | "grade" | "parent" | "subject" | "text";

type SheetProblem = { problem: "no-text" | "unknown-grade"; row: number; value: string };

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
