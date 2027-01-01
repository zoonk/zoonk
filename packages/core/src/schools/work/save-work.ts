import "server-only";
import { type Work, eq, foundRow, tables } from "@zoonk/db";
import { type ReadsOf } from "../access/in-schools";
import { oweTallies } from "../results/owe-tallies";

/** What ends or opens a student's work, with the count of who did it, which it moves. */
export async function saveWork(
  db: ReadsOf<"assignments" | "works">,
  { id, set }: { id: string; set: Partial<typeof tables.works.$inferInsert> },
): Promise<Work> {
  const work = foundRow(
    await db.update(tables.works).set(set).where(eq(tables.works.id, id)).returning(),
  );

  await oweTallies(db, { assignmentIds: [work.assignmentId] });
  return work;
}
