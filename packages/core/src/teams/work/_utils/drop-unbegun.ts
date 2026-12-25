import { type SystemDb } from "../../access/system-db";

/** What they were asked of a course and nobody began, once what they did of it changed. `giveMissing` comes after. */
export async function dropUnbegun(
  db: { teamsWork: Pick<SystemDb["teamsWork"], "deleteMany"> },
  { personIds, trainingId }: { personIds: readonly string[]; trainingId: string },
): Promise<void> {
  await db.teamsWork.deleteMany({
    where: {
      doneOn: null,
      kind: "training",
      personId: { in: [...personIds] },
      startedOn: null,
      trainingId,
    },
  });
}
