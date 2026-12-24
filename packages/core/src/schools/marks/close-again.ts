import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type BookTerm, type TermPlace, type closedTermSchema } from "./book-term";
import { NOT_OWED, addUpCells } from "./cell";
import { saveResult } from "./hold-subject";
import { type BookColumn } from "./mark-columns";
import { type BookStudent, type MarkBook } from "./read-mark-book";

const MAX_WHY = 300;

/** What changing something in a closed term takes, beside someone above the teacher and a second step. */
export const whySchema = z.string().trim().min(1).max(MAX_WHY);

/** A term as it's written down, with the marks it was made from. */
export function toClosedTerm({
  parts,
  value,
}: Pick<BookTerm, "parts" | "value">): z.output<typeof closedTermSchema> {
  return { cells: Object.fromEntries(parts.map(({ cell, column }) => [column.id, cell])), value };
}

/**
 * Works a closed term out again for one student with one mark as it is now. The others stay as they were
 * closed, so nobody's reason for one mark lets in what changed in another.
 */
export async function closeAgain({
  book,
  column,
  db,
  student: { enrollmentId, personId, scale },
  ...place
}: TermPlace & {
  book: MarkBook;
  column: BookColumn;
  db: SchoolsDb;
  student: BookStudent;
}): Promise<number | null> {
  const cell = book.liveCellOf(enrollmentId, column.id) ?? NOT_OWED;
  const others = book.termOf(personId, place).parts.filter((part) => part.column.id !== column.id);
  const parts = cell.state === "notOwed" ? others : [...others, { cell, column }];

  const { value } = addUpCells({
    cells: parts.map((part) => ({ cell: part.cell, weight: part.column.weight })),
    scale,
  });

  await saveResult(db, {
    classId: book.classId,
    data: { calculated: toClosedTerm({ parts, value }) },
    place: { classSubjectId: column.classSubjectId, enrollmentId, termKey: place.termKey },
  });

  return value;
}
