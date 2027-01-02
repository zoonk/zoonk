import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { listRemovableSubjects } from "../classes/unused-subjects";
import { type readYearEnds, waitsForAttendance } from "./judge-year";
import { type MarkBook } from "./read-mark-book";
import { isTermEnding } from "./term-days";

/** What a class's year still waits for once its last week came, so whoever closes it knows where to go. */
export const yearLeftSchema = z.object({
  /** Nobody took attendance, and no year ends without it here. */
  attendance: z.boolean(),
  subjects: z.array(
    z.object({
      id: z.string(),
      /** Nobody was given it and nothing was done in it, so it can leave the class. */
      isUnused: z.boolean(),
      /** Somebody still owes its second exam. */
      owesRecovery: z.boolean(),
      /** The terms still open in it. */
      terms: z.array(z.string()),
    }),
  ),
});

export type YearLeft = z.output<typeof yearLeftSchema>;

/** Null before the year's last week, when nothing is late yet. */
export async function readYearLeft({
  book,
  db,
  ends,
  now,
}: {
  book: MarkBook;
  db: SchoolsDb;
  ends: Awaited<ReturnType<typeof readYearEnds>>;
  now: Date;
}): Promise<YearLeft | null> {
  const { rules, subjects, today } = book;
  const last = rules.terms.at(-1);
  const waiting = ends.filter(({ isClosed, left }) => !isClosed && left === "marks");

  if (!last || !isTermEnding({ term: last, today }) || waiting.length === 0) {
    return null;
  }

  const isOpen = (subjectKey: string, termKey: string) =>
    waiting.some(({ student: { personId } }) => {
      const { closedAt, isOurs, where } = book.termOf(personId, { subjectKey, termKey });
      return closedAt === null && isOurs && where === "here";
    });

  const removable = await listRemovableSubjects({ db, ids: subjects.map(({ id }) => id), now });

  const left = subjects.map(({ id, key }) => ({
    id,
    isUnused: removable.has(id),
    owesRecovery: waiting.some(
      ({ result }) =>
        result.outcome === "recovery" &&
        result.subjects.some((one) => one.key === key && one.outcome === "recovery"),
    ),
    terms: rules.terms.flatMap((term) => (isOpen(key, term.key) ? [term.key] : [])),
  }));

  return {
    attendance: waiting.some(({ result }) => waitsForAttendance(result)),
    subjects: left.filter(({ owesRecovery, terms }) => owesRecovery || terms.length > 0),
  };
}
