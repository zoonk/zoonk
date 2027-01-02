import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { keepsResults } from "../tests/keeps-results";
import { findOwnTestState } from "../tests/own-state";
import { isTryOver } from "../tests/test-clock";
import { readTestRules } from "../tests/test-rules";
import { findLatestTry } from "../work/work-decision";
import { type MarkBook } from "./read-mark-book";

const HOLDS = ["going", "mayRetry", "notTaken", "pageMissing"] as const;

/** A test of a term that somebody can still add to, and who. */
export const openTestSchema = z
  .object({
    assignmentId: z.string(),
    students: z.array(
      z.object({
        enrollmentId: z.string(),
        /** In the middle of it, free to take it, or to take it again, or with a page of theirs not read. */
        is: z.enum(HOLDS),
        name: z.string(),
      }),
    ),
    title: z.string(),
  })
  .meta({ id: "OpenTest" });

type OpenTest = z.output<typeof openTestSchema>;

/**
 * The tests a term waits for: closed over one of them, it would keep a mark that's about to change. A mark
 * the teacher wrote over it is settled, so that student isn't waited for.
 */
export async function listOpenTests({
  book,
  db,
  now,
  subjectKey,
  termKey,
}: {
  book: MarkBook;
  db: SchoolsDb;
  now: Date;
  subjectKey: string;
  termKey: string;
}): Promise<OpenTest[]> {
  const columns = book.columns.filter(
    (column) => column.kind === "test" && !column.isRecovery && column.termKey === termKey,
  );

  if (columns.length === 0) {
    return [];
  }

  const students = book.students.filter(({ hasLeft, personId }) => {
    const { closedAt, isOurs } = book.termOf(personId, { subjectKey, termKey });
    return !hasLeft && isOurs && !closedAt;
  });

  const ids = columns.flatMap(({ assignmentId }) => assignmentId ?? []);
  const tests = await db.query.assignments.findMany({ where: { id: { in: [...ids] } } });
  const works = await db.query.works.findMany({ where: { assignmentId: { in: [...ids] } } });

  return columns.flatMap(({ assignmentId, id, title }): OpenTest[] => {
    const test = tests.find((one) => one.id === assignmentId);

    if (!test) {
      return [];
    }

    const rules = readTestRules(test.rules);

    const holding = students.flatMap(({ enrollmentId, name, personId }): OpenTest["students"] => {
      const cell = book.partOf(enrollmentId, id)?.cell;
      const own = new Set(book.placesOf(personId).map((place) => place.id));

      const tries = works.filter(
        (work) => work.assignmentId === test.id && own.has(work.enrollmentId),
      );

      const latest = findLatestTry(tries);

      if (!cell || cell.isTyped || cell.state === "notOwed") {
        return [];
      }

      if (latest && !isTryOver({ closesAt: test.dueAt, now, work: latest })) {
        return [
          { enrollmentId, is: rules.way === "paper" ? "pageMissing" : "going", name: name.short },
        ];
      }

      const state = findOwnTestState({ now, rules, test, works: tries });

      return rules.way === "screens" && (state === "open" || state === "early")
        ? [{ enrollmentId, is: latest ? "mayRetry" : "notTaken", name: name.short }]
        : [];
    });

    // One open over several days gives no mark before it closes, though everybody is done with it.
    return holding.length > 0 || keepsResults(test, now)
      ? [{ assignmentId: test.id, students: holding, title }]
      : [];
  });
}
