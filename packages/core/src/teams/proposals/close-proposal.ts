import "server-only";
import { matching, tables, type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type Proposal } from "./find-proposal";

/** One that stopped halfway keeps what it did and drops the rest. Null when somebody decided it first. */
export async function closeProposal(
  tx: TransactionClient,
  {
    now,
    personId,
    proposal: { batchId, decidedById, id, organizationId, state },
    userId,
    why,
  }: { now: Date; personId: string; proposal: Proposal; userId: string; why: string },
): Promise<"applied" | "declined" | null> {
  if (state !== "approved" && state !== "waiting") {
    return null;
  }

  const ended = state === "waiting" ? ("declined" as const) : ("applied" as const);

  const { count } = await systemDb(tx, organizationId).teamsProposal.updateMany({
    // Whoever said yes to what was applied stays on it.
    data: { decidedAt: now, decidedById: decidedById ?? personId, state: ended, why: why || null },
    where: { id, state },
  });

  if (count === 0) {
    return null;
  }

  if (batchId) {
    await tx
      .update(tables.contentFixes)
      .set({ decidedAt: now, deciderId: userId, status: "rejected" })
      .where(
        matching.contentFixes({
          batchId,
          organizationId,
          status: { in: ["approved", "proposed"] },
        }),
      );
  }

  return ended;
}
