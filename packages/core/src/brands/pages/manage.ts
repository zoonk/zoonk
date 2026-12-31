import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandSite, type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, companyNameTag } from "../../cache/tags";
import { finishDomain, oweDomain } from "../../domains/lifecycle";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { owePageAcademy } from "../academy/owe-academy";
import { endLostPlan } from "../billing/handle-company-event";
import { sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { findSubscribedBrands } from "../sites/subscription";
import { ACTIVE_OWNER } from "../team/keep-owned";
import { withTeamLocked } from "../team/lock-team";
import { STAFF_VIEW_PARAM } from "./preview";
import { startPages } from "./start-pages";

/** Every company's page, the ones staff asked for last first. */
export async function listBrandPages({
  limit,
  offset,
  search,
}: {
  limit: number;
  offset: number;
  search?: string;
}) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const found = search
    ? ({
        organization: {
          OR: [
            { domain: { like: `%${search.toLowerCase()}%` } },
            { slug: { like: `%${search.toLowerCase()}%` } },
            { name: { ilike: `%${search}%` } },
          ],
        },
      } satisfies Filter<"brandSites">)
    : null;

  const [rows, total] = await Promise.all([
    db.query.brandSites.findMany({
      columns: {
        claimedAt: true,
        firstOpenedAt: true,
        organizationId: true,
        previewKey: true,
        removedAt: true,
        state: true,
      },
      limit,
      offset,
      orderBy: (row, { desc, sql }) => [sql`${row.prospectedAt} desc nulls last`, desc(row.id)],
      with: {
        organization: {
          columns: { domain: true, logo: true, name: true, slug: true },
          with: { members: { columns: { id: true }, limit: 1, where: ACTIVE_OWNER } },
        },
      },
      ...(found && { where: found }),
    }),
    db.$count(tables.brandSites, found ? matching.brandSites(found) : undefined),
  ]);

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organizationId));

  const pages = rows.map(({ organization: { members, ...organization }, previewKey, ...row }) => ({
    ...row,
    /** Nobody is left to own it, which ends its plan. */
    hasLostOwner: row.claimedAt !== null && members.length === 0,
    link: linkTo({ ...row, organization, previewKey }),
    organization,
    subscribed: subscribed.has(row.organizationId),
  }));

  return { pages, status: "ready" as const, total };
}

export type StaffBrandPage = Extract<
  Awaited<ReturnType<typeof listBrandPages>>,
  { pages: unknown }
>["pages"][number];

/** The address someone can open this page at: its private link until a company claims it. */
function linkTo({
  claimedAt,
  organization,
  previewKey,
  removedAt,
  state,
}: {
  claimedAt: Date | null;
  organization: { slug: string };
  previewKey: string;
  removedAt: Date | null;
  state: BrandSite["state"];
}) {
  if (removedAt || state === "refused" || state === "unreadable") {
    return null;
  }

  const path = claimedAt ? "/" : `/open/${previewKey}`;
  return siteUrl({ path, slug: organization.slug });
}

/** The same page for staff to look at, without counting as the company's first open. */
export async function getStaffPageLink(organizationId: string) {
  const staff = await getStaffSessionUser();

  const row =
    staff.status === "ready" && isUuid(organizationId)
      ? await db.query.brandSites.findFirst({
          where: { organizationId },
          with: { organization: { columns: { slug: true } } },
        })
      : null;

  const link = row && linkTo(row);

  if (!link) {
    return null;
  }

  const url = new URL(link);
  url.searchParams.set(STAFF_VIEW_PARAM, "");
  return url.toString();
}

type LanguageSwitch = { language: string; on: boolean };

/** Internal: the caller checked the person and the language. One not written yet starts being written. */
export async function switchLanguage(
  { organizationId, userId }: Pick<BrandActor, "organizationId" | "userId">,
  { language, on }: LanguageSwitch,
) {
  const result = await withTeamLocked(organizationId, async (tx) => {
    const row = await tx.query.brandSites.findFirst({
      where: {
        organization: { members: { role: { in: ["admin", "owner"] }, userId } },
        organizationId,
        removedAt: { isNull: true },
        state: "ready",
      },
    });

    const [primary, ...others] = row?.languages ?? [];

    if (!primary) {
      return { status: "notFound" as const };
    }

    const kept = others.filter((code) => code !== language);
    const enabled = on && language !== primary ? [primary, ...kept, language] : [primary, ...kept];

    const pages = await tx.query.brandPages.findMany({
      columns: { language: true },
      where: { organizationId },
    });

    foundRow(
      await tx
        .update(tables.brandSites)
        .set({ languages: enabled })
        .where(eq(tables.brandSites.organizationId, organizationId))
        .returning({ id: tables.brandSites.id }),
    );

    // What the page got while it was out of this language. A new page owes its own once it's written.
    if (on && pages.some((page) => page.language === language)) {
      await owePageAcademy(tx, { organizationId, userId });
    }

    const jobs = enabled
      .filter((code) => !pages.some((page) => page.language === code))
      .map((code) => ({ language: code, organizationId }));

    return { jobs, status: "saved" as const };
  });

  revalidateCourseContent(sitePageTags(organizationId));

  if (result.status === "saved") {
    await startPages(result.jobs);
  }

  return result;
}

/**
 * Offers the page in one more language, or in one less. The page's main language always stays. Only
 * what the person switched is sent, so two admins never undo each other's.
 */
export async function setBrandLanguage({
  language,
  on,
  organizationId,
}: LanguageSwitch & { organizationId?: string }) {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  return isValidLocale(language)
    ? switchLanguage(actor, { language, on })
    : { status: "invalid" as const };
}

export async function removeBrandPage({
  approval,
  organizationId,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "removeBrandPage", organizationId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const removedAt = new Date();

  const result = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const row = await tx.query.brandSites.findFirst({
      where: { organizationId },
      with: { organization: { columns: { slug: true } } },
    });

    if (!row) {
      return null;
    }

    if (!row.removedAt) {
      foundRow(
        await tx
          .update(tables.brandSites)
          .set({ removedAt })
          .where(eq(tables.brandSites.organizationId, organizationId))
          .returning({ id: tables.brandSites.id }),
      );
    }

    return { domain: await oweDomain(tx, { organizationId }), slug: row.organization.slug };
  });

  if (!result) {
    return { status: "notFound" as const };
  }

  revalidateCourseContent([
    ...sitePageTags(organizationId),
    companyNameTag(result.slug),
    COURSE_LIST_CACHE_TAG,
  ]);

  await endLostPlan(organizationId);

  if (result.domain) {
    await finishDomain(result.domain);
  }

  return { status: "removed" as const };
}
