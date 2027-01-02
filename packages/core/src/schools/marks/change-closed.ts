import "server-only";
import { isDeepStrictEqual } from "node:util";
import { eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolFields, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { toJson } from "../work/to-json";
import { findScale } from "./book-cell";
import { type BookTerm } from "./book-term";
import { addUpCells } from "./cell";
import { type ClosedTerm, type Contribution } from "./closed-term";
import { type BookColumn } from "./mark-columns";
import { type BookStudent, type MarkBook } from "./read-mark-book";
import { settleYear } from "./settle-year";

const MAX_WHY = 300;

/** What changing something in a closed term takes, beside someone above the teacher and a second step. */
export const whySchema = z.string().trim().min(1).max(MAX_WHY);

/** Whoever makes the change: whether they're above the teacher, and their reason once they gave one. */
export type Changer = { mayChangeClosed: boolean; why: string | undefined };

/** A term as it's written down, with everything it was made from. */
export function toClosedTerm({
  gradeKey,
  parts,
  value,
}: Pick<BookTerm, "gradeKey" | "parts" | "value">): ClosedTerm {
  return { gradeKey, parts, value };
}

/** What a mark says: what it was made of when it filled itself, and otherwise its value. */
function sayPart(part: Contribution | null) {
  return part && part.cell.state !== "notOwed"
    ? [part.cell.state, part.cell.from ?? part.cell.value]
    : null;
}

export function isSamePart(a: Contribution | null, b: Contribution | null): boolean {
  return isDeepStrictEqual(sayPart(a), sayPart(b));
}

/** The same list with one mark as it is now. Its name and weight stay as they were closed. */
function replacePart(parts: readonly Contribution[], next: Contribution): Contribution[] {
  const isThere = parts.some(({ columnId }) => columnId === next.columnId);

  return isThere
    ? parts.map((part) =>
        part.columnId === next.columnId
          ? { ...part, cell: next.cell, enrollmentId: next.enrollmentId }
          : part,
      )
    : [...parts, next];
}

/**
 * The one door to a closed term. Each student's own closed result is found by subject and term, whichever
 * class closed it, one mark in it is changed, and it adds up again from its own list and nothing else. It
 * takes someone above the teacher, a reason and a second step, or none of it is saved, and it never leaves a
 * mark missing. Then whoever's year was closed has it worked out again, in the class that closed it.
 */
export async function changeClosed({
  book,
  changes,
  column: { termKey },
  db,
  now,
  school,
  subjectKey,
  who: { mayChangeClosed, why },
}: {
  book: MarkBook;
  /** Each student's mark as it is now, only for those whose term is closed. */
  changes: readonly { next: Contribution; student: BookStudent }[];
  column: Pick<BookColumn, "termKey">;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  subjectKey: string;
  who: Changer;
}): Promise<SchoolFields> {
  if (changes.length === 0) {
    return {};
  }

  if (!mayChangeClosed) {
    return refuse("someoneAbove");
  }

  const changed = changes.map(({ next, student }) => {
    const term = book.termOf(student.personId, { subjectKey, termKey });
    const parts = replacePart(term.parts, next);
    const { missing, value } = addUpCells({ cells: parts, scale: findScale(book.rules, term) });

    return missing > 0 ? refuse("missing") : { parts, student, term, value };
  });

  if (!why) {
    return refuse("whyNeeded");
  }

  for (const { parts, term, value } of changed) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .update(tables.termResults)
      .set({ calculated: toJson(toClosedTerm({ gradeKey: term.gradeKey, parts, value })) })
      .where(eq(tables.termResults.id, term.resultId ?? ""))
      .returning({ id: tables.termResults.id })
      .then(foundRow);
  }

  await settleYear({
    db,
    now,
    personIds: changed.map(({ student }) => student.personId),
    school,
    yearId: book.year.id,
  });

  return {
    moved: changed
      .map(
        ({ student, term, value }) => `${student.name.full} ${term.value ?? "–"} → ${value ?? "–"}`,
      )
      .join(", "),
    why,
  };
}
