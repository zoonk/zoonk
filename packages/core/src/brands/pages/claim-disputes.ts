import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  type BrandClaimProof,
  type Filter,
  type TransactionClient,
  and,
  asc,
  count,
  db,
  eq,
  foundRow,
  isNotNull,
  matching,
  min,
  tables,
} from "@zoonk/db";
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
  const open = {
    organizationId,
    settledAt: { isNull: true },
    userId,
  } satisfies Filter<"brandClaimDisputes">;

  const updated =
    (
      await tx
        .update(tables.brandClaimDisputes)
        .set({ proof })
        .where(matching.brandClaimDisputes(open))
    ).rowCount ?? 0;

  if (updated === 0) {
    await tx.insert(tables.brandClaimDisputes).values({ organizationId, proof, userId });
  }
}

const waiting = {
  organization: { brandSite: { removedAt: { isNull: true } } },
  settledAt: { isNull: true },
} satisfies Filter<"brandClaimDisputes">;

/** Internal bridge for Admin's inbox, which checks staff itself. */
export function countClaimDisputes() {
  return db
    .select({ count: count(), oldest: min(tables.brandClaimDisputes.createdAt) })
    .from(tables.brandClaimDisputes)
    .where(matching.brandClaimDisputes(waiting))
    .then(foundRow);
}

/** Oldest first: who asks, who runs the page now, and what would change hands with it. */
export async function listClaimDisputes() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const person = { columns: { email: true, id: true, name: true } } as const;

  const rows = await db.query.brandClaimDisputes.findMany({
    columns: { createdAt: true, id: true, proof: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: waiting,
    with: {
      organization: {
        columns: { domain: true, id: true, logo: true, name: true, slug: true },
        extras: {
          namedLearners: (row) =>
            db.$count(
              tables.brandPeople,
              and(
                eq(tables.brandPeople.organizationId, row.id),
                isNotNull(tables.brandPeople.consentedAt),
              ),
            ),
        },
        with: {
          brandSite: { columns: { claimProof: true, claimedAt: true } },
          members: {
            columns: { role: true },
            orderBy: { createdAt: "asc" },
            with: { user: person },
          },
        },
      },
      user: person,
    },
  });

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organization.id));

  const disputes = rows.map(({ organization, ...dispute }) => {
    const { brandSite, ...company } = organization;

    return {
      ...dispute,
      company: {
        ...company,
        claimProof: brandSite?.claimProof ?? null,
        claimedAt: brandSite?.claimedAt ?? null,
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

  const settled = await db.transaction(async (tx) => {
    const dispute = await tx.query.brandClaimDisputes.findFirst({
      where: { ...waiting, id: disputeId },
      with: {
        organization: { with: { brandSite: { columns: { languages: true } } } },
        user: { columns: { email: true } },
      },
    });

    if (!dispute) {
      return null;
    }

    const { organizationId, proof, userId } = dispute;
    await lockBrandProducts(tx, organizationId);

    const updated =
      (
        await tx
          .update(tables.brandClaimDisputes)
          .set({ outcome, settledAt: new Date(), settledById: gate.userId })
          .where(matching.brandClaimDisputes({ id: disputeId, settledAt: { isNull: true } }))
      ).rowCount ?? 0;

    if (updated === 0) {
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
    former && finishHandover({ former, news: message }),
  ]);

  return { status: "settled" as const };
}
