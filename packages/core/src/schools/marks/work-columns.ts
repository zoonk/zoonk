import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { isByHand } from "./mark-columns";
import { type TypedMark } from "./typed-mark";

type Typed = { columnId: string; student: { enrollmentId: string }; typed: TypedMark };

/** Whether somebody's closed term, in this class or in the one they moved to, was made with a column. */
export async function isInClosedTerm(db: SchoolsDb, columnId: string): Promise<boolean> {
  const row = await db.termResult.findFirst({
    select: { id: true },
    where: {
      calculated: { array_contains: [{ columnId }], path: ["parts"] },
      closedAt: { not: null },
    },
  });

  return row !== null;
}

/**
 * The columns a piece of work is in: the one it fills, and the ones a teacher writes that asked for it.
 * `isGraded` is once a mark was written in the one it fills, or a closed term has it: the work stays then.
 */
export async function readWorkColumns(
  db: SchoolsDb,
  assignmentId: string,
): Promise<{ askedByIds: string[]; isGraded: boolean; ownIds: string[]; titles: string[] }> {
  const columns = await db.markColumn.findMany({
    include: { _count: { select: { marks: true } } },
    where: { assignmentId },
  });

  const own = columns.filter((column) => !isByHand(column));
  let isGraded = own.some(({ _count }) => _count.marks > 0);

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
  await db.markColumn.updateMany({
    data: { assignmentId: null },
    where: { id: { in: askedByIds } },
  });

  await db.markColumn.deleteMany({ where: { id: { in: ownIds } } });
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

  const columns = await db.markColumn.findMany({
    include: { assignment: { include: { works: { select: { enrollmentId: true } } } } },
    where: { assignmentId: { not: null }, id: { in: [...byColumn.keys()] } },
  });

  for (const { assignment, id, ...column } of columns) {
    const graded = new Set(byColumn.get(id)?.map(({ student }) => student.enrollmentId));

    if (assignment && isByHand(column)) {
      const began = new Set(assignment.works.map(({ enrollmentId }) => enrollmentId));
      const { enrollmentIds } = assignment;
      const left = enrollmentIds.filter((one) => !graded.has(one) || began.has(one));

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.work.updateMany({
        data: { finishedAt: now, state: "finished" },
        where: { assignmentId: assignment.id, enrollmentId: { in: [...graded] }, state: "started" },
      });

      if (left.length > 0) {
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await db.assignment.update({ data: { enrollmentIds: left }, where: { id: assignment.id } });
      } else {
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await dropWorkColumns(db, { askedByIds: [id], ownIds: [] });
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await db.assignment.delete({ where: { id: assignment.id } });
      }
    }
  }
}
