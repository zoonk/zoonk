import { tables } from "@zoonk/db";
import { matching } from "../../access/matching";
import { type Deletes } from "../../access/open-door";

/** What they were asked of a course and nobody began, once what they did of it changed. `giveMissing` comes after. */
export async function dropUnbegun(
  db: Deletes<"teamsWorks">,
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
