import "server-only";
import { randomUUID } from "node:crypto";
import {
  type BrandClaimProof,
  type BrandDomain,
  type TransactionClient,
  executeSql,
  found,
  related,
  sql,
} from "@zoonk/db";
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
  const { name } = await tx.orm.public.Organization.where({ id: organizationId })
    .select("name")
    .firstOrThrow();

  const { id } = await tx.orm.public.Organization.create({
    kind: "hidden",
    name,
    slug: `hidden-${randomUUID()}`,
  });

  const handover = await tx.orm.public.BrandHandover.select("id").create({
    claimProof,
    disputeId,
    hiddenId: id,
    organizationId,
  });

  await tx.orm.public.BrandHandoverPerson.createAndCount(
    people.map(({ role, userId }) => ({ handoverId: handover.id, role, userId })),
  );

  return id;
}

/**
 * Everything a handover does to the team that had the page. A new thing a team can have goes here.
 *
 * Meant to stay with the page, for whoever runs it next: its public courses and products, documents
 * for customers with their files, job openings, what people asked for with how many asked, and
 * everyone's plans.
 */
async function endTeam(tx: TransactionClient, handover: Handover): Promise<FormerTeam> {
  const { organizationId } = handover;

  const team = await tx.orm.public.Member.where({ organizationId })
    .select("role", "userId")
    .include("user", (user) => user.select("email"))
    .all();

  const hiddenId = await hideTeam(tx, handover, team);
  const move = { from: organizationId, to: hiddenId };

  // Ended for good: they set these up again if the page comes back.
  await tx.orm.public.Invitation.where({ organizationId }).deleteAndCount();
  await tx.orm.public.Member.where({ organizationId }).deleteAndCount();
  await endConnections(tx, { organizationId });
  await tx.orm.public.BrandProblem.where({ organizationId }).updateAndCount({ publishedAt: null });
  const domain = await oweDomain(tx, organizationId);
  const planEnded = await moveBill(tx, move);
  await found(tx.orm.public.BrandSite.where({ organizationId }).updateAll({ toolsSeeTeam: false }));

  // Kept for `returnToTeam`.
  await putAgreementsAway(tx, { hiddenId, organizationId });
  const tags = await moveTeamContent(tx, { ...move, hides: true });

  return { domain, emails: team.map(({ user }) => related(user).email), hiddenId, planEnded, tags };
}

type Kept = { hiddenId: string; organizationId: string };

/** People agreed with the team they knew, so the next one counts them and names nobody. */
async function putAgreementsAway(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await executeSql(
    sql`
    INSERT INTO brand_handover_agreements
      (handover_id, user_id, consented_at, followed_at, follow_agreed_at, news_seen_at)
    SELECT handover.id, person.user_id, person.consented_at, person.followed_at,
      person.follow_agreed_at, person.news_seen_at
    FROM brand_people person JOIN brand_handovers handover ON handover.hidden_id = ${hiddenId}::uuid
    WHERE person.organization_id = ${organizationId}::uuid
      AND COALESCE(person.consented_at, person.followed_at, person.follow_agreed_at) IS NOT NULL
  `,
    tx,
  );

  await tx.orm.public.BrandPerson.where({ organizationId }).updateAndCount({
    consentedAt: null,
    followAgreedAt: null,
    followedAt: null,
    newsSeenAt: null,
  });
}

async function bringAgreementsBack(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await executeSql(
    sql`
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
  `,
    tx,
  );

  await tx.orm.public.BrandHandoverAgreement.where((row) =>
    row.handover.some((handover) => handover.hiddenId.eq(hiddenId)),
  ).deleteAndCount();
}

/** After `giveBrandPage` gave the page back to the team `hiddenId` was made for. */
export async function returnToTeam(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<string[]> {
  await found(tx.orm.public.BrandHandover.where({ hiddenId }).updateAll({ undoneAt: new Date() }));
  await bringAgreementsBack(tx, { hiddenId, organizationId });
  return moveTeamContent(tx, { from: hiddenId, hides: false, to: organizationId });
}

/** Deletes for good what a hidden company still keeps. Its bills stay. */
export async function deleteHidden(tx: TransactionClient, hiddenId: string) {
  const deleted = await deleteTeamContent(tx, hiddenId);

  await tx.orm.public.BrandHandoverPerson.where((row) =>
    row.handover.some((handover) => handover.hiddenId.eq(hiddenId)),
  ).deleteAndCount();

  await tx.orm.public.BrandHandoverAgreement.where((row) =>
    row.handover.some((handover) => handover.hiddenId.eq(hiddenId)),
  ).deleteAndCount();

  await found(tx.orm.public.BrandHandover.where({ hiddenId }).updateAll({ sweptAt: new Date() }));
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

  const { claimProof, claimedAt } = await tx.orm.public.BrandSite.where({ organizationId })
    .select("claimProof", "claimedAt")
    .firstOrThrow();

  const former = claimedAt ? await endTeam(tx, { claimProof, disputeId, organizationId }) : null;

  await tx.orm.public.Member.createAndCount(
    people.map(({ role, userId }) => ({ organizationId, role, userId })),
  );

  await found(
    tx.orm.public.BrandSite.where({ organizationId }).updateAll({
      claimProof: proof,
      claimedAt: new Date(),
    }),
  );

  return former;
}
