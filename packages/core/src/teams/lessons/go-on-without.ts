import "server-only";
import { type TransactionClient, sql, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { finishWhoWaited } from "../trainings/finish-who-waited";

/**
 * In the write that sets a lesson aside, whoever wrote it. Nobody who had it left waits for it, and whoever had nothing
 * else left is done. When it's written again, whoever is still in the course begins it anew, never at the screens
 * our checks took away.
 */
export async function goOnWithout(tx: TransactionClient, lessonId: string): Promise<void> {
  const parts = await everyCompanyDb(tx).query.teamsOwnParts.findMany({
    columns: { organizationId: true, userId: true, workId: true },
    where: { doneAt: { isNull: true }, lessonId },
  });

  const byCompany = Map.groupBy(parts, ({ organizationId }) => organizationId);

  await inTurn(byCompany, async ([organizationId, theirs]) => {
    await systemDb(tx, organizationId)
      .update(tables.teamsOwnParts)
      .set({
        lastSeenAt: null,
        lessonVersion: null,
        place: null,
        tries: sql`${tables.teamsOwnParts.tries} + 1`,
      })
      .where(matching.teamsOwnParts({ doneAt: { isNull: true }, lessonId }));

    const given = theirs.find(({ workId }) => workId !== null);

    if (given) {
      await finishWhoWaited(tx, { organizationId, userId: given.userId });
    }
  });
}
