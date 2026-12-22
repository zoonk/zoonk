import "server-only";
import { randomUUID } from "node:crypto";
import { type BrandClaimProof, type BrandDomain, type TransactionClient } from "@zoonk/db";
import { moveBill } from "../billing/move-bill";
import { endConnections } from "../connections/_utils/end-connections";
import { oweDomain } from "../domains/lifecycle";
import { lockTeam } from "../team/lock-team";
import { deleteTeamContent, moveTeamContent } from "../team/team-content";

/** Whoever ran the page before, what they lost with it, and where the rest is kept. */
export type FormerTeam = {
  domain: BrandDomain | null;
  emails: string[];
  hiddenId: string;
  planEnded: boolean;
  /** Cached reads of what moved. */
  tags: string[];
};

/** For the write around `giveBrandPage`: a company can have hundreds of lessons to move. */
export const HANDOVER_TIMEOUT = { timeout: 60_000 };

type Handover = {
  claimProof: BrandClaimProof | null;
  disputeId: string | null;
  organizationId: string;
};

type Person = { role: string; userId: string };

/**
 * Makes the company that keeps what the last team leaves. It has no page and no members, which is
 * what every read asks for, so what moves there is out of everyone's reach at once.
 */
async function hideTeam(
  tx: TransactionClient,
  { claimProof, disputeId, organizationId }: Handover,
  people: Person[],
): Promise<string> {
  const { name } = await tx.organization.findUniqueOrThrow({
    select: { name: true },
    where: { id: organizationId },
  });

  const { id } = await tx.organization.create({
    data: { kind: "hidden", name, slug: `hidden-${randomUUID()}` },
  });

  await tx.brandHandover.create({
    data: {
      claimProof,
      disputeId,
      hiddenId: id,
      organizationId,
      people: { create: people.map(({ role, userId }) => ({ role, userId })) },
    },
  });

  return id;
}

/** Everything a handover does to the team that had the page. A new thing a team can have goes here. */
async function endTeam(tx: TransactionClient, handover: Handover): Promise<FormerTeam> {
  const { organizationId } = handover;

  const team = await tx.member.findMany({
    select: { role: true, user: { select: { email: true } }, userId: true },
    where: { organizationId },
  });

  const hiddenId = await hideTeam(tx, handover, team);
  const move = { from: organizationId, to: hiddenId };

  // Ended for good: they set these up again if the page comes back.
  await tx.invitation.deleteMany({ where: { organizationId } });
  await tx.member.deleteMany({ where: { organizationId } });
  await endConnections(tx, { organizationId });
  await tx.brandProblem.updateMany({ data: { publishedAt: null }, where: { organizationId } });
  const domain = await oweDomain(tx, organizationId);
  const planEnded = await moveBill(tx, move);
  await tx.brandSite.update({ data: { toolsSeeTeam: false }, where: { organizationId } });

  // Kept for `returnToTeam`.
  const tags = await moveTeamContent(tx, { ...move, hides: true });

  return { domain, emails: team.map(({ user }) => user.email), hiddenId, planEnded, tags };
}

/** After `giveBrandPage` gave the page back to the team `hiddenId` was made for. */
export async function returnToTeam(
  tx: TransactionClient,
  { hiddenId, organizationId }: { hiddenId: string; organizationId: string },
): Promise<string[]> {
  await tx.brandHandover.update({ data: { undoneAt: new Date() }, where: { hiddenId } });
  return moveTeamContent(tx, { from: hiddenId, hides: false, to: organizationId });
}

/** Deletes for good what a hidden company still keeps. Its bills stay. */
export async function deleteHidden(tx: TransactionClient, hiddenId: string) {
  const deleted = await deleteTeamContent(tx, hiddenId);
  await tx.brandHandoverPerson.deleteMany({ where: { handover: { hiddenId } } });
  await tx.brandHandover.update({ data: { sweptAt: new Date() }, where: { hiddenId } });
  return deleted;
}

/**
 * Makes `people` the only ones who run the page. Whoever had it loses everything `endTeam` lists;
 * null when nobody did. `finishHandover` follows the write.
 */
export async function giveBrandPage(
  tx: TransactionClient,
  {
    disputeId = null,
    organizationId,
    people,
    proof,
  }: {
    disputeId?: string | null;
    organizationId: string;
    people: readonly Person[];
    proof: BrandClaimProof | null;
  },
): Promise<FormerTeam | null> {
  await lockTeam(tx, organizationId);

  const { claimProof, claimedAt } = await tx.brandSite.findUniqueOrThrow({
    select: { claimProof: true, claimedAt: true },
    where: { organizationId },
  });

  const former = claimedAt ? await endTeam(tx, { claimProof, disputeId, organizationId }) : null;

  await tx.member.createMany({
    data: people.map(({ role, userId }) => ({ organizationId, role, userId })),
  });

  await tx.brandSite.update({
    data: { claimProof: proof, claimedAt: new Date() },
    where: { organizationId },
  });

  return former;
}
