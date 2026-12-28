import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { findTermToFinish } from "./hold-subject";
import { type MarkBook } from "./read-mark-book";
import { findShownTerm } from "./shown-term";

/** What a class's report cards are: a term some subject closed to print, or only what's left of the year. */
export async function findPapers({
  classId,
  db,
  mayClose,
}: {
  classId: string;
  db: SchoolsDb;
  mayClose: boolean;
}): Promise<"left" | "print" | null> {
  const closed = await db.query.termResults.findFirst({
    columns: { id: true },
    where: { classId, closedAt: { isNotNull: true }, termKey: { isNotNull: true } },
  });

  if (closed) {
    return "print";
  }

  return mayClose ? "left" : null;
}

/** The term a page opens on, and one before it that has marks and that nobody closed. */
export async function findTerms({
  book,
  db,
  mayMark,
  subjectKey,
}: {
  book: MarkBook;
  db: SchoolsDb;
  mayMark: boolean;
  subjectKey: string;
}) {
  const {
    classId,
    columns,
    rules: { terms },
    today,
  } = book;

  const shown = await findShownTerm({ classId, db, terms, today });
  const toFinish = mayMark ? findTermToFinish({ book, subjectKey }) : null;
  const isEarlier = toFinish && shown && toFinish.starts < shown.starts;
  const hasMarks = columns.some(({ termKey }) => termKey === toFinish?.key);
  return { shown, waitingTerm: isEarlier && hasMarks ? toFinish.key : null };
}
