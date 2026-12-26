import { type PracticeRun, type TransactionClient, tables } from "@zoonk/db";
import { settleHoldInWrite } from "../../brands/billing/charges";
import { matching } from "../../teams/access/matching";
import { type OwnDb } from "../../teams/access/own-db";
import { startByPractice } from "../../teams/lessons/start-course";
import { finishWork } from "../../teams/work/finish-work";
import { countsAsPracticed } from "../mood";
import { type OpenRun, type RunResult, lastState, playRun, runResultSchema } from "../practice-run";

export type InPractice = { db: OwnDb; now: Date; organizationId: string; tx: TransactionClient };

/**
 * That it was practiced is the one thing the company hears. Somebody who said they were in danger never has
 * to do it again, and a try by whoever writes the situation never counts.
 */
export async function closeRun({
  db,
  ending,
  now,
  open,
  organizationId,
  result = {},
  tx,
}: InPractice & {
  ending: NonNullable<PracticeRun["ending"]>;
  open: OpenRun;
  result?: Partial<RunResult>;
}): Promise<void> {
  const { run } = open;

  const counts =
    !open.page.tryOf &&
    (ending === "danger" ||
      ending === "theyLeft" ||
      (run.channel === "colleague" && ending === "personLeft") ||
      countsAsPracticed(lastState(playRun(open))));

  const count =
    (
      await db
        .update(tables.practiceRuns)
        .set({
          endedAt: now,
          ending,
          result: runResultSchema.parse({ ...open.result, ...result, counts, partner: null }),
        })
        .where(matching.practiceRuns({ endedAt: { isNull: true }, id: run.id }))
    ).rowCount ?? 0;

  if (count === 0) {
    return;
  }

  if (counts && run.workId) {
    // Nobody heard what two colleagues said, so it's one part of a course and never stands in for its lessons.
    if (run.channel !== "colleague") {
      await startByPractice({ db, now, organizationId, tx }, run.workId);
    }

    await finishWork(tx, { facts: { practiced: true }, now, organizationId, workId: run.workId });
  }

  // Last, since the bill's lock comes after a person's and a work's. The review still goes on it.
  if (run.holdId) {
    await settleHoldInWrite(tx, run.holdId);
  }
}
