import { foundRow, tables } from "@zoonk/db";
import { type TeamsWorld } from "../teams-world";

/** Somebody has the course, whatever giving it would ask first. */
export async function giveOne(
  { db }: Pick<TeamsWorld, "db">,
  work: { dueOn?: Date; personId: string; trainingId: string },
): Promise<void> {
  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({ kind: "training", trainingId: work.trainingId })
      .returning(),
  );

  await db.insert(tables.teamsWorks).values({ ...work, assignmentId, kind: "training" });
}
