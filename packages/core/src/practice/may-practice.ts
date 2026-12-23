import { type TransactionClient } from "@zoonk/db";
import { type OwnDb } from "../teams/access/own-db";
import { refuse } from "../teams/access/teams-answer";
import { hasLivePlan } from "../teams/has-live-plan";
import { type PracticeRun } from "./practice-run";

/**
 * Whether a new practice may start. It's read in the write that starts one, and never again: whoever is in one
 * finishes it, whatever the company turns off meanwhile. With a colleague it costs nothing, so it always may.
 */
export async function checkMayPractice({
  channel,
  db,
  organizationId,
  tx,
}: {
  channel: PracticeRun["channel"];
  db: OwnDb;
  organizationId: string;
  tx: TransactionClient;
}): Promise<void> {
  if (channel === "colleague") {
    return;
  }

  const [company, isPaid] = await Promise.all([
    db.teamsCompany.findFirst(),
    hasLivePlan(organizationId, { db: tx }),
  ]);

  if (!(channel === "phone" ? company?.callsOn : company?.chatsOn)) {
    refuse(channel === "phone" ? "callsOff" : "chatsOff");
  }

  if (!isPaid) {
    refuse("noPlan");
  }
}
