import "server-only";
import { sendBrandClaimNews } from "@zoonk/auth/brand-claim-emails";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandClaimProof, type TransactionClient, prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { findSubscribedBrands } from "../sites/subscription";
import { TEAM_COURSE, endTeamStudy } from "../team/_utils/end-team-study";
import { lockTeam } from "../team/lock-team";

type News = Omit<Parameters<typeof sendBrandClaimNews>[0], "to">;

/** The page has already changed hands or not, so mail that doesn't leave is reported, never undone. */
export async function tellAboutClaim(news: News & { to: readonly string[] }): Promise<void> {
  const { to, ...message } = news;

  await Promise.all(
    to.map((address) =>
      sendBrandClaimNews({ ...message, to: address }).catch((error: unknown) => {
        reportFailure("Company claim email failed", { error, key: news.news });
      }),
    ),
  );
}

/** Whoever proves the address may be a stranger, so the last team's private material isn't theirs. */
async function hideTeamContent(tx: TransactionClient, organizationId: string): Promise<void> {
  const archivedAt = new Date();

  await endTeamStudy(tx, { organizationId });

  await tx.brandDocument.updateMany({
    data: { archivedAt },
    where: { archivedAt: null, audience: "team", organizationId },
  });

  await tx.course.updateMany({
    data: { archivedAt },
    where: { ...TEAM_COURSE, archivedAt: null, organizationId },
  });
}

/** Gives the page to one person alone. Returns the addresses of whoever ran it before. */
export async function giveBrandPage({
  organizationId,
  proof,
  tx,
  userId,
}: {
  organizationId: string;
  proof: BrandClaimProof;
  tx: TransactionClient;
  userId: string;
}): Promise<string[]> {
  await lockTeam(tx, organizationId);

  const before = await tx.member.findMany({
    select: { user: { select: { email: true } } },
    where: { organizationId, userId: { not: userId } },
  });

  await tx.invitation.deleteMany({ where: { organizationId } });
  await tx.member.deleteMany({ where: { organizationId } });
  await tx.member.create({ data: { organizationId, role: "owner", userId } });

  await hideTeamContent(tx, organizationId);

  await tx.brandSite.update({
    data: { claimProof: proof, claimedAt: new Date() },
    where: { organizationId },
  });

  return before.map((member) => member.user.email);
}

export async function openClaimDispute({
  organizationId,
  proof,
  tx,
  userId,
}: {
  organizationId: string;
  proof: BrandClaimProof;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const open = { organizationId, settledAt: null, userId };
  const { count } = await tx.brandClaimDispute.updateMany({ data: { proof }, where: open });

  if (count === 0) {
    await tx.brandClaimDispute.create({ data: { organizationId, proof, userId } });
  }
}

const waiting = { organization: { brandSite: { removedAt: null } }, settledAt: null } as const;

/** Internal bridge for Admin's inbox, which checks staff itself. */
export function countClaimDisputes() {
  return prisma.brandClaimDispute.aggregate({
    _count: { id: true },
    _min: { createdAt: true },
    where: waiting,
  });
}

/** Oldest first: who asks, who runs the page now, and what would change hands with it. */
export async function listClaimDisputes() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const person = { select: { email: true, id: true, name: true } };

  const rows = await prisma.brandClaimDispute.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      createdAt: true,
      id: true,
      organization: {
        select: {
          _count: { select: { brandPeople: { where: { consentedAt: { not: null } } } } },
          brandSite: { select: { claimProof: true, claimedAt: true } },
          domain: true,
          id: true,
          logo: true,
          members: { orderBy: { createdAt: "asc" }, select: { role: true, user: person } },
          name: true,
          slug: true,
        },
      },
      proof: true,
      user: person,
    },
    where: waiting,
  });

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organization.id));

  const disputes = rows.map(({ organization, ...dispute }) => {
    const { _count, brandSite, ...company } = organization;

    return {
      ...dispute,
      company: {
        ...company,
        claimProof: brandSite?.claimProof ?? null,
        claimedAt: brandSite?.claimedAt ?? null,
        namedLearners: _count.brandPeople,
        subscribed: subscribed.has(company.id),
        url: siteUrl({ path: "/", slug: company.slug }),
      },
    };
  });

  return { disputes, status: "ready" as const };
}

export type ClaimDispute = Extract<
  Awaited<ReturnType<typeof listClaimDisputes>>,
  { disputes: unknown }
>["disputes"][number];

/**
 * `granted` makes the person who asked the page's only owner and ends everyone else's access.
 * `kept` changes nothing. Both tell the person who asked.
 */
export async function settleClaimDispute({
  approval,
  disputeId,
  outcome,
}: {
  approval?: PasskeyAssertion;
  disputeId: string;
  outcome: "granted" | "kept";
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { disputeId, kind: "settleBrandClaim", outcome },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const settled = await prisma.$transaction(async (tx) => {
    const dispute = await tx.brandClaimDispute.findUnique({
      include: {
        organization: { include: { brandSite: { select: { languages: true } } } },
        user: { select: { email: true } },
      },
      where: { ...waiting, id: disputeId },
    });

    if (!dispute) {
      return null;
    }

    const { organizationId, proof, userId } = dispute;
    await lockBrandProducts(tx, organizationId);

    const { count } = await tx.brandClaimDispute.updateMany({
      data: { outcome, settledAt: new Date(), settledById: gate.userId },
      where: { id: disputeId, settledAt: null },
    });

    if (count === 0) {
      return null;
    }

    const before =
      outcome === "granted" ? await giveBrandPage({ organizationId, proof, tx, userId }) : [];

    return { before, dispute };
  });

  if (!settled) {
    return { status: "notFound" as const };
  }

  const { before, dispute } = settled;
  const { domain, id, name, slug, brandSite } = dispute.organization;

  const message = {
    company: name,
    domain: domain ?? "",
    language: brandSite?.languages[0] ?? "en",
    url: siteUrl({ path: "/", slug }),
  };

  revalidateCourseContent(sitePageTags(id));

  await Promise.all([
    tellAboutClaim({ ...message, news: outcome, to: [dispute.user.email] }),
    tellAboutClaim({ ...message, news: "lost", to: before }),
  ]);

  return { status: "settled" as const };
}
