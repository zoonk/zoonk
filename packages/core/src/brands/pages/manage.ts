import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandSite, prisma } from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { getBrandActor } from "../_utils/brand-actor";
import { expireDomain, tryRemoval } from "../domains/lifecycle";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { findSubscribedBrands } from "../sites/subscription";
import { withTeamLocked } from "../team/lock-team";
import { STAFF_VIEW_PARAM } from "./preview";
import { startPages } from "./start-pages";

const details = {
  claimProof: true,
  claimedAt: true,
  firstOpenedAt: true,
  languages: true,
  organization: {
    select: {
      brandPages: { select: { editedAt: true, language: true } },
      domain: true,
      name: true,
      slug: true,
    },
  },
  organizationId: true,
  prospectedAt: true,
  removedAt: true,
  siteKind: true,
  state: true,
} as const;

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

  const where = {
    organization: search
      ? {
          OR: [
            { domain: { contains: search.toLowerCase() } },
            { slug: { contains: search.toLowerCase() } },
            { name: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : undefined,
  };

  const [rows, total] = await Promise.all([
    prisma.brandSite.findMany({
      orderBy: [{ prospectedAt: { nulls: "last", sort: "desc" } }, { id: "desc" }],
      select: {
        claimedAt: true,
        firstOpenedAt: true,
        organization: { select: { domain: true, logo: true, name: true, slug: true } },
        organizationId: true,
        previewKey: true,
        removedAt: true,
        state: true,
      },
      skip: offset,
      take: limit,
      where,
    }),
    prisma.brandSite.count({ where }),
  ]);

  const subscribed = await findSubscribedBrands(rows.map((row) => row.organizationId));

  const pages = rows.map(({ previewKey, ...row }) => ({
    ...row,
    link: linkTo({ ...row, previewKey }),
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
      ? await prisma.brandSite.findUnique({
          include: { organization: { select: { slug: true } } },
          where: { organizationId },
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

export async function getBrandPageSettings(organizationId?: string) {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const page = await prisma.brandSite.findUnique({
    select: details,
    where: { organizationId: actor.organizationId, removedAt: null },
  });

  return page ? { page, status: "ready" as const } : { status: "notFound" as const };
}

export async function setBrandLanguages({
  organizationId,
  languages,
}: {
  organizationId?: string;
  languages: string[];
}) {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!languages.every((language) => isValidLocale(language))) {
    return { status: "invalid" as const };
  }

  const id = actor.organizationId;

  const result = await withTeamLocked(id, async (tx) => {
    const row = await tx.brandSite.findUnique({
      where: {
        organization: {
          members: { some: { role: { in: ["admin", "owner"] }, userId: actor.userId } },
        },
        organizationId: id,
        removedAt: null,
        state: "ready",
      },
    });

    const primary = row?.languages[0];

    if (!primary) {
      return { status: "notFound" as const };
    }

    const enabled = [...new Set([primary, ...languages])];

    const pages = await tx.brandPage.findMany({
      select: { language: true },
      where: { organizationId: id },
    });

    await tx.brandSite.update({ data: { languages: enabled }, where: { organizationId: id } });

    const jobs = enabled
      .filter((language) => !pages.some((page) => page.language === language))
      .map((language) => ({ language, organizationId: id }));

    return { jobs, status: "saved" as const };
  });

  revalidateCourseContent(sitePageTags(id));

  if (result.status === "saved") {
    await startPages(result.jobs);
  }

  return result;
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

  const result = await prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const row = await tx.brandSite.findUnique({
      include: { organization: { select: { brandDomain: true, slug: true } } },
      where: { organizationId },
    });

    if (!row) {
      return null;
    }

    const { brandDomain } = row.organization;

    if (!row.removedAt) {
      await tx.brandSite.update({ data: { removedAt }, where: { organizationId } });
    }

    if (brandDomain) {
      await tx.brandDomain.update({
        data: { removeOwedAt: removedAt, verifiedAt: null },
        where: { id: brandDomain.id },
      });
    }

    return row.organization;
  });

  if (!result) {
    return { status: "notFound" as const };
  }

  revalidateCourseContent([
    ...sitePageTags(organizationId),
    siteHostTag(`${result.slug}.zoonk.app`),
  ]);

  if (result.brandDomain) {
    expireDomain(result.brandDomain);
    await tryRemoval(result.brandDomain.id);
  }

  return { status: "removed" as const };
}
