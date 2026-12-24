import "server-only";
import { type TransactionClient, prisma, queryRows, sql } from "@zoonk/db";
import { type BrandActor } from "../_utils/brand-actor";
import { type BrandActionRefusal } from "../approvals/define-brand-action";
import { holdsRole, readBrandRole } from "./roles";

/** Changes to a company that depend on what it has now run one at a time. */
export async function lockTeam(tx: TransactionClient, organizationId: string): Promise<void> {
  await queryRows(
    sql`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE`,
    {},
    tx,
  );
}

export function withTeamLocked<Result>(
  organizationId: string,
  run: (tx: TransactionClient) => Promise<Result>,
): Promise<Result> {
  return prisma.transaction(async (tx) => {
    await lockTeam(tx, organizationId);
    return run(tx);
  });
}

/** Read inside the lock, so an owner removed a moment earlier changes nothing. */
export async function isStillOwner(
  tx: TransactionClient,
  { organizationId, userId }: Pick<BrandActor, "organizationId" | "userId">,
): Promise<boolean> {
  const member = await tx.orm.public.Member.where({ organizationId, userId }).first();

  const role = member && readBrandRole(member.role);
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
  await tx.orm.public.Invitation.where({
    inviterId: userId,
    organizationId,
    status: "pending",
  }).deleteAndCount();
}
