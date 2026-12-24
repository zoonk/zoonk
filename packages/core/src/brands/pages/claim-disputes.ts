import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandClaimProof, type TransactionClient, listOf, prisma, related } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { findSubscribedBrands } from "../sites/subscription";
import { finishHandover, tellAboutClaim } from "./claim-news";
import { HANDOVER_TIMEOUT, giveBrandPage } from "./give-page";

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
  const count = await tx.orm.public.BrandClaimDispute.where(open).updateAndCount({ proof });

  if (count === 0) {
    await tx.orm.public.BrandClaimDispute.create({ organizationId, proof, userId });
  }
}

const waiting = prisma.orm.public.BrandClaimDispute.fragment((disputes) =>
  disputes
    .where({ settledAt: null })
    .where((dispute) =>
      dispute.organization.some((company) => company.brandSite.some({ removedAt: null })),
    ),
);

/** Internal bridge for Admin's inbox, which checks staff itself. */
export function countClaimDisputes() {
  return prisma.orm.public.BrandClaimDispute.with(waiting).aggregate((disputes) => ({
    count: disputes.count(),
    oldest: disputes.min("createdAt"),
  }));
}

/** Oldest first: who asks, who runs the page now, and what would change hands with it. */
export async function listClaimDisputes() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const found = await prisma.orm.public.BrandClaimDispute.with(waiting)
    .select("createdAt", "id", "proof")
    .include("organization", (company) =>
      company
        .select("domain", "id", "logo", "name", "slug")
        .include("brandPeople", (people) =>
          people.where((person) => person.consentedAt.isNotNull()).count(),
        )
        .include("brandSite", (site) => site.select("claimProof", "claimedAt"))
        .include("members", (members) =>
          members
            .orderBy((member) => member.createdAt.asc())
            .select("role")
            .include("user", (user) => user.select("email", "id", "name")),
        ),
    )
    .include("user", (user) => user.select("email", "id", "name"))
    .orderBy([(dispute) => dispute.createdAt.asc(), (dispute) => dispute.id.asc()])
    .all();

  const rows = found.map(({ organization, user, ...dispute }) => {
    const { members, ...company } = related(organization);

    return {
      ...dispute,
      organization: {
        ...company,
        members: members.map((member) => ({ role: member.role, user: related(member.user) })),
      },
      user: related(user),
    };
  });

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organization.id));

  const disputes = rows.map(({ organization, ...dispute }) => {
    const { brandPeople, brandSite, ...company } = organization;

    return {
      ...dispute,
      company: {
        ...company,
        claimProof: brandSite?.claimProof ?? null,
        claimedAt: brandSite?.claimedAt ?? null,
        namedLearners: brandPeople,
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

  const settled = await prisma.transaction(async (tx) => {
    const dispute = await tx.orm.public.BrandClaimDispute.where({ id: disputeId })
      .with(waiting)
      .include("organization", (organization) =>
        organization.include("brandSite", (brandSiteRow) => brandSiteRow.select("languages")),
      )
      .include("user", (user) => user.select("email"))
      .first();

    if (!dispute) {
      return null;
    }

    const { organizationId, proof, userId } = dispute;
    await lockBrandProducts(tx, organizationId);

    const count = await tx.orm.public.BrandClaimDispute.where({
      id: disputeId,
      settledAt: null,
    }).updateAndCount({ outcome, settledAt: new Date(), settledById: gate.userId });

    if (count === 0) {
      return null;
    }

    const former =
      outcome === "granted"
        ? await giveBrandPage(tx, {
            disputeId,
            organizationId,
            people: [{ role: "owner", userId }],
            proof,
          })
        : null;

    return { dispute, former };
  }, HANDOVER_TIMEOUT);

  if (!settled) {
    return { status: "notFound" as const };
  }

  const { dispute, former } = settled;
  const { domain, id, name, slug, brandSite } = related(dispute.organization);

  const message = {
    company: name,
    domain: domain ?? "",
    language: listOf(brandSite?.languages ?? null)[0] ?? "en",
    url: siteUrl({ path: "/", slug }),
  };

  revalidateCourseContent(sitePageTags(id));

  await Promise.all([
    tellAboutClaim({ ...message, news: outcome, to: [related(dispute.user).email] }),
    former && finishHandover({ former, news: message }),
  ]);

  return { status: "settled" as const };
}
