import "server-only";
import { type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { type BrandActor } from "../_utils/brand-actor";
import { type BrandActionRefusal } from "../approvals/define-brand-action";
import { holdsRole, readBrandRole } from "./roles";

/** Changes to a company that depend on what it has now run one at a time. */
export async function lockTeam(tx: TransactionClient, organizationId: string): Promise<void> {
  await tx.execute(
    sql`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE`,
  );
}

export function withTeamLocked<Result>(
  organizationId: string,
  run: (tx: TransactionClient) => Promise<Result>,
): Promise<Result> {
  return db.transaction(async (tx) => {
    await lockTeam(tx, organizationId);
    return run(tx);
  });
}

/** Read inside the lock, so an owner removed a moment earlier changes nothing. */
export async function isStillOwner(
  tx: TransactionClient,
  { organizationId, userId }: Pick<BrandActor, "organizationId" | "userId">,
): Promise<boolean> {
  const member = await tx.query.members.findFirst({ where: { organizationId, userId } });

  const role = member ? readBrandRole(member.role) : null;
  return role !== null && holdsRole(role, "owner");
}

/**
 * An owner's change to their company's team. Changes run one at a time and read again, inside the
 * lock, that the person is still an owner, so an owner removed a moment earlier changes nothing and
 * two changes can't remove the last one.
 */
export function changeTeam<Result>(
  actor: Pick<BrandActor, "organizationId" | "userId">,
  run: (tx: TransactionClient) => Promise<Result>,
): Promise<BrandActionRefusal | Result> {
  return withTeamLocked(actor.organizationId, async (tx) =>
    (await isStillOwner(tx, actor)) ? run(tx) : { problem: "gone", status: "refused" },
  );
}

/** An invitation is only as good as the owner who sent it. */
export async function withdrawInvitationsFrom({
  organizationId,
  tx,
  userId,
}: {
  organizationId: string;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  await tx
    .delete(tables.invitations)
    .where(matching.invitations({ inviterId: userId, organizationId, status: "pending" }));
}
