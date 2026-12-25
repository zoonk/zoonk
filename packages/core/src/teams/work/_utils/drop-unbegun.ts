import { matching, tables } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";

/** What they were asked of a course and nobody began, once what they did of it changed. `giveMissing` comes after. */
export async function dropUnbegun(
  db: SystemDb,
  { personIds, trainingId }: { personIds: readonly string[]; trainingId: string },
): Promise<void> {
  await db
    .delete(tables.teamsWorks)
    .where(
      matching.teamsWorks({
        doneOn: { isNull: true },
        kind: "training",
        personId: { in: [...personIds] },
        startedOn: { isNull: true },
        trainingId,
      }),
    );
}
