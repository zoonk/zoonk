import { type TransactionClient } from "@zoonk/db";
import { type OwnDb } from "../../teams/access/own-db";
import { type PracticeRun } from "../practice-run";

export type PracticeReads = { db: OwnDb; tx: Pick<TransactionClient, "liveCallConnection"> };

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
  const run = await db.practiceRun.findFirst({
    where: { channel: { not: "colleague" }, ...which, copiedFromId, endedAt: null },
  });

  if (!run) {
    return null;
  }

  const [lines, calls] = await Promise.all([
    db.practiceLine.count({ where: { runId: run.id } }),
    tx.liveCallConnection.count({ where: { conversationId: run.id, startedAt: { not: null } } }),
  ]);

  return lines === opensWith && calls === 0 ? run : null;
}
