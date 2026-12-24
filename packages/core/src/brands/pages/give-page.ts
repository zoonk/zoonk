import "server-only";
import { randomUUID } from "node:crypto";
import { type BrandClaimProof, type BrandDomain, type TransactionClient } from "@zoonk/db";
import { takeTeamWordsOff } from "../academy/team-courses";
import { moveBill } from "../billing/move-bill";
import { endConnections } from "../connections/_utils/end-connections";
import { oweDomain } from "../domains/lifecycle";
import { lockTeam } from "../team/lock-team";
import { bringSetupBack, deleteSetup, putSetupAway } from "../team/setup-content";
import { deleteTeamContent, moveTeamContent } from "../team/team-content";
import { dropTeamWebsites } from "../websites/drop-proofs";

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

/**
 * Everything a handover does to the team that had the page. A new thing a team can have goes here.
 *
 * Meant to stay with the page, for whoever runs it next: its products, the public courses this team
 * never changed, documents
 * for customers with their files but no website on another domain, job openings, what people asked for with how many asked, and
 * everyone's plans. A page that never went live has shown nobody any of it, so what the team gave it
 * leaves with them (`putSetupAway`).
 */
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

  // Read before its history moves away with it.
  await takeTeamWordsOff(tx, organizationId);

  await dropTeamWebsites(tx, organizationId);
  const { state } = await tx.brandSite.findUniqueOrThrow({ where: { organizationId } });

  // Once its websites count as nobody's, so no proof leaves with them.
  const setupTags = state === "ready" ? [] : await putSetupAway(tx, move);

  const domain = await oweDomain(tx, organizationId);
  const planEnded = await moveBill(tx, move);
  await tx.brandSite.update({ data: { toolsSeeTeam: false }, where: { organizationId } });

  // Kept for `returnToTeam`.
  await putAgreementsAway(tx, { hiddenId, organizationId });
  const tags = await moveTeamContent(tx, { ...move, hides: true });

  return {
    domain,
    emails: team.map(({ user }) => user.email),
    hiddenId,
    planEnded,
    tags: [...setupTags, ...tags],
  };
}

type Kept = { hiddenId: string; organizationId: string };

/** People agreed with the team they knew, so the next one counts them and names nobody. */
async function putAgreementsAway(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO brand_handover_agreements
      (handover_id, user_id, consented_at, followed_at, follow_agreed_at, news_seen_at)
    SELECT handover.id, person.user_id, person.consented_at, person.followed_at,
      person.follow_agreed_at, person.news_seen_at
    FROM brand_people person JOIN brand_handovers handover ON handover.hidden_id = ${hiddenId}::uuid
    WHERE person.organization_id = ${organizationId}::uuid
      AND COALESCE(person.consented_at, person.followed_at, person.follow_agreed_at) IS NOT NULL
  `;

  await tx.brandPerson.updateMany({
    data: { consentedAt: null, followAgreedAt: null, followedAt: null, newsSeenAt: null },
    where: { organizationId },
  });
}

async function bringAgreementsBack(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO brand_people
      (organization_id, user_id, consented_at, followed_at, follow_agreed_at, news_seen_at)
    SELECT ${organizationId}::uuid, kept.user_id, kept.consented_at, kept.followed_at,
      kept.follow_agreed_at, kept.news_seen_at
    FROM brand_handover_agreements kept JOIN brand_handovers handover ON handover.id = kept.handover_id
    WHERE handover.hidden_id = ${hiddenId}::uuid
    ON CONFLICT (organization_id, user_id) DO UPDATE SET
      consented_at = EXCLUDED.consented_at,
      followed_at = EXCLUDED.followed_at,
      follow_agreed_at = EXCLUDED.follow_agreed_at,
      news_seen_at = EXCLUDED.news_seen_at,
      updated_at = now()
  `;

  await tx.brandHandoverAgreement.deleteMany({ where: { handover: { hiddenId } } });
}

/** After `giveBrandPage` gave the page back to the team `hiddenId` was made for. */
export async function returnToTeam(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<string[]> {
  await tx.brandHandover.update({ data: { undoneAt: new Date() }, where: { hiddenId } });
  await bringAgreementsBack(tx, { hiddenId, organizationId });
  const setupTags = await bringSetupBack(tx, { from: hiddenId, to: organizationId });

  const tags = await moveTeamContent(tx, { from: hiddenId, hides: false, to: organizationId });

  return [...setupTags, ...tags];
}

/** Deletes for good what a hidden company still keeps. Its bills stay. */
export async function deleteHidden(tx: TransactionClient, hiddenId: string) {
  const deleted = await deleteTeamContent(tx, hiddenId);
  const files = await deleteSetup(tx, hiddenId);
  await tx.brandHandoverPerson.deleteMany({ where: { handover: { hiddenId } } });
  await tx.brandHandoverAgreement.deleteMany({ where: { handover: { hiddenId } } });
  await tx.brandHandover.update({ data: { sweptAt: new Date() }, where: { hiddenId } });
  return { ...deleted, files: [...deleted.files, ...files] };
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
    // Its new owners are written to about their own setup.
    data: {
      academyMailedAt: null,
      claimProof: proof,
      claimedAt: new Date(),
      setupRemindedAt: null,
    },
    where: { organizationId },
  });

  return former;
}
