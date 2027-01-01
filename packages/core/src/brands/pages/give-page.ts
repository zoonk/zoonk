import "server-only";
import { randomUUID } from "node:crypto";
import {
  type BrandClaimProof,
  type SiteDomain,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { oweDomain } from "../../domains/lifecycle";
import { takeTeamWordsOff } from "../academy/team-courses";
import { moveBill } from "../billing/move-bill";
import { endConnections } from "../connections/_utils/end-connections";
import { followsOf } from "../following/_utils/follows-of";
import { lockTeam } from "../team/lock-team";
import { bringSetupBack, deleteSetup, putSetupAway, putUnseenAway } from "../team/setup-content";
import { deleteTeamContent, moveTeamContent } from "../team/team-content";
import { dropTeamWebsites } from "../websites/drop-proofs";
import { openClaimedPage } from "./open-page";

/** Whoever ran the page before, what they lost with it, and where the rest is kept. */
export type FormerTeam = {
  domain: SiteDomain | null;
  emails: string[];
  hiddenId: string;
  planEnded: boolean;
  /** Cached reads of what moved. */
  tags: string[];
};

/** For the write around `giveBrandPage`: a company can have hundreds of lessons to move. */
export const HANDOVER_TIMEOUT = { timeoutMs: 60_000 };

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
  const { name } = foundRow(
    await tx.query.organizations.findFirst({
      columns: { name: true },
      where: { id: organizationId },
    }),
  );

  const { id } = foundRow(
    await tx
      .insert(tables.organizations)
      .values({ kind: "hidden", name, slug: `hidden-${randomUUID()}` })
      .returning(),
  );

  const handover = foundRow(
    await tx
      .insert(tables.brandHandovers)
      .values({ claimProof, disputeId, hiddenId: id, organizationId })
      .returning({ id: tables.brandHandovers.id }),
  );

  if (people.length > 0) {
    await tx
      .insert(tables.brandHandoverPeople)
      .values(people.map(({ role, userId }) => ({ handoverId: handover.id, role, userId })));
  }

  return id;
}

/**
 * Everything a handover does to the team that had the page. A new thing a team can have goes here.
 *
 * Meant to stay with the page, for whoever runs it next: its products, the public courses this team
 * never changed, documents
 * for customers with their files but no website on another domain, job openings, what people asked for with how many asked, and
 * everyone's plans. What nobody was ever shown leaves with the team: courses it hadn't published
 * (`putUnseenAway`), and all it gave a page that never went live (`putSetupAway`).
 */
async function endTeam(tx: TransactionClient, handover: Handover): Promise<FormerTeam> {
  const { organizationId } = handover;

  const team = await tx.query.members.findMany({
    columns: { role: true, userId: true },
    where: { organizationId },
    with: { user: { columns: { email: true } } },
  });

  const hiddenId = await hideTeam(tx, handover, team);
  const move = { from: organizationId, to: hiddenId };

  // Ended for good: they set these up again if the page comes back.
  await tx.delete(tables.invitations).where(eq(tables.invitations.organizationId, organizationId));
  await tx.delete(tables.members).where(eq(tables.members.organizationId, organizationId));
  await endConnections(tx, { organizationId });

  // Read before its history moves away with it.
  await takeTeamWordsOff(tx, organizationId);

  await dropTeamWebsites(tx, organizationId);
  const { state } = foundRow(await tx.query.brandSites.findFirst({ where: { organizationId } }));

  // Once its websites count as nobody's, so no proof leaves with them.
  const setupTags = await (state === "ready" ? putUnseenAway(tx, move) : putSetupAway(tx, move));

  const domain = await oweDomain(tx, { organizationId });
  const planEnded = await moveBill(tx, move);

  foundRow(
    await tx
      .update(tables.brandSites)
      .set({ toolsSeeTeam: false })
      .where(eq(tables.brandSites.organizationId, organizationId))
      .returning({ id: tables.brandSites.id }),
  );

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

/**
 * People agreed with the team they knew, followed its page and products and finished its lessons, so
 * the next one counts who learns there and names nobody.
 */
async function putAgreementsAway(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await tx.execute(sql`
    INSERT INTO brand_handover_agreements
      (handover_id, user_id, consented_at, follow_agreed_at)
    SELECT handover.id, person.user_id, person.consented_at, person.follow_agreed_at
    FROM brand_people person JOIN brand_handovers handover ON handover.hidden_id = ${hiddenId}::uuid
    WHERE person.organization_id = ${organizationId}::uuid
      AND COALESCE(person.consented_at, person.follow_agreed_at) IS NOT NULL
  `);

  await tx
    .update(tables.brandPeople)
    .set({ consentedAt: null, followAgreedAt: null })
    .where(eq(tables.brandPeople.organizationId, organizationId));

  const handover = foundRow(await tx.query.brandHandovers.findFirst({ where: { hiddenId } }));

  await tx
    .update(tables.follows)
    .set({ handoverId: handover.id })
    .where(matching.follows(followsOf(organizationId)));

  await moveFinishes(tx, { from: organizationId, to: hiddenId });
}

/** Who finished what on the page goes with the team they agreed to show it to. */
async function moveFinishes(
  tx: TransactionClient,
  { from, to }: { from: string; to: string },
): Promise<void> {
  await tx
    .update(tables.brandFinishes)
    .set({ organizationId: to })
    .where(eq(tables.brandFinishes.organizationId, from));
}

async function bringAgreementsBack(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<void> {
  await moveFinishes(tx, { from: hiddenId, to: organizationId });

  await tx.execute(sql`
    INSERT INTO brand_people
      (organization_id, user_id, consented_at, follow_agreed_at)
    SELECT ${organizationId}::uuid, kept.user_id, kept.consented_at, kept.follow_agreed_at
    FROM brand_handover_agreements kept JOIN brand_handovers handover ON handover.id = kept.handover_id
    WHERE handover.hidden_id = ${hiddenId}::uuid
    ON CONFLICT (organization_id, user_id) DO UPDATE SET
      consented_at = EXCLUDED.consented_at,
      follow_agreed_at = EXCLUDED.follow_agreed_at,
      updated_at = now()
  `);

  await tx
    .delete(tables.brandHandoverAgreements)
    .where(matching.brandHandoverAgreements({ handover: { hiddenId } }));

  // Someone may follow the same page as it is now, and that one stays.
  await tx.execute(sql`
    DELETE FROM follows kept USING brand_handovers handover, follows live
    WHERE handover.hidden_id = ${hiddenId}::uuid AND kept.handover_id = handover.id
      AND live.handover_id IS NULL AND live.user_id = kept.user_id
      AND (live.organization_id, live.product_id) IS NOT DISTINCT FROM (kept.organization_id, kept.product_id)
  `);

  await tx
    .update(tables.follows)
    .set({ handoverId: null })
    .where(matching.follows({ handover: { hiddenId } }));
}

/** After `giveBrandPage` gave the page back to the team `hiddenId` was made for. */
export async function returnToTeam(
  tx: TransactionClient,
  { hiddenId, organizationId }: Kept,
): Promise<string[]> {
  foundRow(
    await tx
      .update(tables.brandHandovers)
      .set({ undoneAt: new Date() })
      .where(eq(tables.brandHandovers.hiddenId, hiddenId))
      .returning({ id: tables.brandHandovers.id }),
  );

  await bringAgreementsBack(tx, { hiddenId, organizationId });
  const setupTags = await bringSetupBack(tx, { from: hiddenId, to: organizationId });

  const tags = await moveTeamContent(tx, { from: hiddenId, hides: false, to: organizationId });

  return [...setupTags, ...tags];
}

/** Deletes for good what a hidden company still keeps. Its bills stay. */
export async function deleteHidden(tx: TransactionClient, hiddenId: string) {
  const deleted = await deleteTeamContent(tx, hiddenId);
  const files = await deleteSetup(tx, hiddenId);

  await tx
    .delete(tables.brandHandoverPeople)
    .where(matching.brandHandoverPeople({ handover: { hiddenId } }));

  await tx
    .delete(tables.brandHandoverAgreements)
    .where(matching.brandHandoverAgreements({ handover: { hiddenId } }));

  await tx.delete(tables.follows).where(matching.follows({ handover: { hiddenId } }));

  await tx.delete(tables.brandFinishes).where(eq(tables.brandFinishes.organizationId, hiddenId));

  foundRow(
    await tx
      .update(tables.brandHandovers)
      .set({ sweptAt: new Date() })
      .where(eq(tables.brandHandovers.hiddenId, hiddenId))
      .returning({ id: tables.brandHandovers.id }),
  );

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

  const { claimProof, claimedAt } = foundRow(
    await tx.query.brandSites.findFirst({
      columns: { claimProof: true, claimedAt: true },
      where: { organizationId },
    }),
  );

  const former = claimedAt ? await endTeam(tx, { claimProof, disputeId, organizationId }) : null;

  if (people.length > 0) {
    await tx
      .insert(tables.members)
      .values(people.map(({ role, userId }) => ({ organizationId, role, userId })));
  }

  foundRow(
    await tx
      .update(tables.brandSites)
      // Its new owners are written to about their own setup.
      .set({ claimProof: proof, claimedAt: new Date(), setupRemindedAt: null })
      .where(eq(tables.brandSites.organizationId, organizationId))
      .returning({ id: tables.brandSites.id }),
  );

  await openClaimedPage(tx, organizationId);

  return former;
}
