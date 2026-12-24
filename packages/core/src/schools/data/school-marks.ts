import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { closedTermSchema } from "../marks/book-term";
import { type FamilyMarks } from "./family-marks";
import { type EnrolledRow } from "./read-students";
import { type Writers } from "./record-writers";

/** What a closed term's marks were made from, homework and tests included, which have no row of their own. */
function readClosedCells({
  calculated,
  classSubjectId,
  closedAt,
  termKey,
}: EnrolledRow["results"][number]) {
  return closedAt && classSubjectId && termKey
    ? Object.entries(closedTermSchema.parse(calculated).cells)
    : [];
}

/** The columns closed terms name, by id. */
export async function readColumnTitles(
  db: SchoolsDb,
  enrollments: readonly EnrolledRow[],
): Promise<ReadonlyMap<string, string>> {
  const ids = enrollments.flatMap(({ results }) =>
    results.flatMap((result) => readClosedCells(result).map(([id]) => id)),
  );

  const columns = await db.markColumn.findMany({
    select: { id: true, title: true },
    where: { id: { in: [...new Set(ids)] } },
  });

  return new Map(columns.map(({ id, title }) => [id, title]));
}

/** Everything the school has: a closed term as it was closed, and the marks of the ones still open. */
export function toSchoolMarks({
  row,
  titles,
  writers: { toCell, toSubject, toTerm, toValue },
}: {
  row: EnrolledRow;
  titles: ReadonlyMap<string, string>;
  writers: Writers;
}): FamilyMarks {
  const closed = row.results.flatMap((result) =>
    readClosedCells(result).map(([columnId, cell]) => ({ cell, columnId, result })),
  );

  const isClosed = new Set(closed.map(({ columnId }) => columnId));

  return {
    marks: [
      ...closed.map(({ cell, columnId, result: { classSubject, termKey } }) => ({
        subject: toSubject(classSubject?.subjectKey ?? ""),
        term: toTerm(termKey ?? ""),
        title: titles.get(columnId) ?? "",
        value: toCell(cell),
      })),
      ...row.marks
        .filter(({ columnId }) => !isClosed.has(columnId))
        .map(({ column, isExcused, level, number }) => ({
          subject: toSubject(column.classSubject.subjectKey),
          term: toTerm(column.termKey),
          title: column.title,
          value: isExcused ? "" : (level ?? toValue(number)),
        })),
    ],
    results: row.results.flatMap(({ calculated, classSubject, comment, termKey }) =>
      classSubject && termKey
        ? [
            {
              comment: comment ?? "",
              subject: toSubject(classSubject.subjectKey),
              term: toTerm(termKey),
              value: toValue(closedTermSchema.nullable().parse(calculated)?.value),
            },
          ]
        : [],
    ),
  };
}
