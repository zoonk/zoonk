import "server-only";
import { eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { oweTallies } from "../results/owe-tallies";
import { isByHand } from "./mark-columns";
import { type TypedMark } from "./typed-mark";

type Typed = { columnId: string; student: { enrollmentId: string }; typed: TypedMark };

/** Whether somebody's closed term, in this class or in the one they moved to, was made with a column. */
export async function isInClosedTerm(db: SchoolsDb, columnId: string): Promise<boolean> {
  const row = await db.query.termResults.findFirst({
    columns: { id: true },
    where: {
      RAW: ({ calculated }) => jsonAt(calculated, ["parts"]).contains([{ columnId }]),
      closedAt: { isNotNull: true },
    },
  });

  return row !== undefined;
}

/**
 * The columns a piece of work is in: the one it fills, and the ones a teacher writes that asked for it.
 * `isGraded` is once a mark was written in the one it fills, or a closed term has it: the work stays then.
 */
export async function readWorkColumns(
  db: SchoolsDb,
  assignmentId: string,
): Promise<{ askedByIds: string[]; isGraded: boolean; ownIds: string[]; titles: string[] }> {
  const columns = await db.query.markColumns.findMany({
    where: { assignmentId },
    with: { marks: { columns: { id: true }, limit: 1 } },
  });

  const own = columns.filter((column) => !isByHand(column));
  let isGraded = own.some(({ marks }) => marks.length > 0);

  for (const { id } of own) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection, and work fills one column.
    isGraded ||= await isInClosedTerm(db, id);
  }

  return {
    askedByIds: columns.filter((column) => isByHand(column)).map(({ id }) => id),
    isGraded,
    ownIds: own.map(({ id }) => id),
    titles: columns.map(({ title }) => title),
  };
}

/** Lets go of work that's taken back: the empty column it filled goes, and one a teacher writes stays. */
export async function dropWorkColumns(
  db: SchoolsDb,
  {
    askedByIds,
    ownIds,
  }: Pick<Awaited<ReturnType<typeof readWorkColumns>>, "askedByIds" | "ownIds">,
): Promise<void> {
  await db
    .update(tables.markColumns)
    .set({ assignmentId: null })
    .where(matching.markColumns({ id: { in: [...askedByIds] } }));

  await db.delete(tables.markColumns).where(matching.markColumns({ id: { in: [...ownIds] } }));
}

/**
 * Once a mark is written in a teacher's own column, whoever has it isn't asked for the work anymore. What
 * they began is over. Whoever hadn't begun isn't on its list, and with nobody left the work goes, since an
 * empty list is the whole class.
 */
export async function endAskedWork({
  db,
  marks,
  now,
}: {
  db: SchoolsDb;
  marks: readonly Typed[];
  now: Date;
}): Promise<void> {
  const byColumn = Map.groupBy(
    marks.filter(({ typed }) => typed.is !== "blank"),
    ({ columnId }) => columnId,
  );

  const columns = await db.query.markColumns.findMany({
    where: { assignmentId: { isNotNull: true }, id: { in: [...byColumn.keys()] } },
    with: { assignment: { with: { works: { columns: { enrollmentId: true } } } } },
  });

  for (const { assignment, id, ...column } of columns) {
    const graded = new Set(byColumn.get(id)?.map(({ student }) => student.enrollmentId));

    if (assignment && isByHand(column)) {
      const began = new Set(assignment.works.map(({ enrollmentId }) => enrollmentId));
      const { enrollmentIds } = assignment;
      const left = enrollmentIds.filter((one) => !graded.has(one) || began.has(one));

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.works)
        .set({ finishedAt: now, state: "finished" })
        .where(
          matching.works({
            assignmentId: assignment.id,
            enrollmentId: { in: [...graded] },
            state: "started",
          }),
        );

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await oweTallies(db, { assignmentIds: [assignment.id] });

      if (left.length > 0) {
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await db
          .update(tables.assignments)
          .set({ enrollmentIds: left })
          .where(eq(tables.assignments.id, assignment.id))
          .returning({ id: tables.assignments.id })
          .then(foundRow);
      } else {
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await dropWorkColumns(db, { askedByIds: [id], ownIds: [] });
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await db
          .delete(tables.assignments)
          .where(eq(tables.assignments.id, assignment.id))
          .returning({ id: tables.assignments.id })
          .then(foundRow);
      }
    }
  }
}
