import { eq, matching, tables, type TransactionClient } from "@zoonk/db";
import { type OwnDb } from "../../teams/access/own-db";
import { type PracticeRun } from "../practice-run";

export type PracticeReads = { db: OwnDb; tx: TransactionClient };

type Which = Partial<Pick<PracticeRun, "channel" | "copiedFromId" | "situationId" | "workId">>;

/**
 * One they opened, by chat or phone, and have said nothing in since. It isn't a time they practiced, and
 * starting the same thing again goes back to it: an answer that got lost, or a look before leaving, never
 * uses up another. A call she picked up isn't one, since its minutes run from there and can't start over.
 */
export async function findUnspoken(
  { db, tx }: PracticeReads,
  { copiedFromId = null, ...which }: Which = {},
  opensWith = 1,
): Promise<PracticeRun | null> {
  const run = await db.query.practiceRuns.findFirst({
    where: { channel: { ne: "colleague" }, ...which, copiedFromId, endedAt: { isNull: true } },
  });

  if (!run) {
    return null;
  }

  const [lines, calls] = await Promise.all([
    db.$count(tables.practiceLines, eq(tables.practiceLines.runId, run.id)),
    tx.$count(
      tables.liveCallConnections,
      matching.liveCallConnections({ conversationId: run.id, startedAt: { isNotNull: true } }),
    ),
  ]);

  return lines === opensWith && calls === 0 ? run : null;
}
