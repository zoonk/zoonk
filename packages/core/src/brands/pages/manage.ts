import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  type BrandSite,
  and,
  countRows,
  found,
  likePattern,
  listOf,
  or,
  prisma,
  related,
} from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { endPlanOfLostPage } from "../billing/handle-company-event";
import { finishDomain, oweDomain } from "../domains/lifecycle";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { findSubscribedBrands } from "../sites/subscription";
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

  const matching = prisma.orm.public.BrandSite.with(
    (sites) =>
      search &&
      sites.where((site) =>
        site.organization.some((company) =>
          or(
            company.domain.like(likePattern.contains(search.toLowerCase())),
            company.slug.like(likePattern.contains(search.toLowerCase())),
            company.name.ilike(likePattern.contains(search)),
          ),
        ),
      ),
  );

  const [rows, total] = await Promise.all([
    matching
      .orderBy([(row) => row.prospectedAt.desc({ nulls: "last" }), (row) => row.id.desc()])
      .offset(offset)
      .limit(limit)
      .select("claimedAt", "firstOpenedAt", "organizationId", "previewKey", "removedAt", "state")
      .include("organization", (organizationRows) =>
        organizationRows.select("domain", "logo", "name", "slug"),
      )
      .all(),
    countRows(matching),
  ]);

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organizationId));

  const pages = rows.map(({ previewKey, ...row }) => ({
    ...row,
    link: linkTo({ ...row, previewKey }),
    subscribed: subscribed.has(row.organizationId),
  }));

  return { pages, status: "ready" as const, total };
}

/** The address someone can open this page at: its private link until a company claims it. */
function linkTo({
  claimedAt,
  organization,
  previewKey,
  removedAt,
  state,
}: {
  claimedAt: Date | null;
  organization: { slug: string } | null;
  previewKey: string;
  removedAt: Date | null;
  state: BrandSite["state"];
}) {
  if (removedAt || state === "refused" || state === "unreadable") {
    return null;
  }

  const path = claimedAt ? "/" : `/open/${previewKey}`;
  return siteUrl({ path, slug: related(organization).slug });
}

/** The same page for staff to look at, without counting as the company's first open. */
export async function getStaffPageLink(organizationId: string) {
  const staff = await getStaffSessionUser();

  const row =
    staff.status === "ready" && isUuid(organizationId)
      ? await prisma.orm.public.BrandSite.where({ organizationId })
          .include("organization", (organizationRows) => organizationRows.select("slug"))
          .first()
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
    const row = await tx.orm.public.BrandSite.where((brandSite) =>
      and(
        brandSite.organization.some((organization) =>
          organization.members.some((member) =>
            and(member.role.in(["admin", "owner"]), member.userId.eq(userId)),
          ),
        ),
        brandSite.organizationId.eq(organizationId),
        brandSite.removedAt.isNull(),
        brandSite.state.eq("ready"),
      ),
    ).first();

    const [primary, ...others] = listOf(row?.languages ?? null);

    if (!primary) {
      return { status: "notFound" as const };
    }

    const kept = others.filter((code) => code !== language);
    const enabled = on && language !== primary ? [primary, ...kept, language] : [primary, ...kept];

    const pages = await tx.orm.public.BrandPage.where({ organizationId }).select("language").all();

    await found(
      tx.orm.public.BrandSite.where({ organizationId }).updateAll({ languages: enabled }),
    );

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

  const result = await prisma.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const row = await tx.orm.public.BrandSite.where({ organizationId })
      .include("organization", (organizationRows) => organizationRows.select("slug"))
      .first();

    if (!row) {
      return null;
    }

    if (!row.removedAt) {
      await found(tx.orm.public.BrandSite.where({ organizationId }).updateAll({ removedAt }));
    }

    return { domain: await oweDomain(tx, organizationId), slug: related(row.organization).slug };
  });

  if (!result) {
    return { status: "notFound" as const };
  }

  revalidateCourseContent([
    ...sitePageTags(organizationId),
    siteHostTag(`${result.slug}.zoonk.app`),
    COURSE_LIST_CACHE_TAG,
  ]);

  await endPlanOfLostPage(organizationId);

  if (result.domain) {
    await finishDomain(result.domain);
  }

  return { status: "removed" as const };
}
