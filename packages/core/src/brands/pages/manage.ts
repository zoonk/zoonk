import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { getBrandActor } from "../_utils/brand-actor";
import { expireDomain, finishRemoval } from "../domains/lifecycle";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { withTeamLocked } from "../team/lock-team";
import { startPages } from "./start-pages";

const PAGE_SIZE = 50;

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

export async function listBrandPages({ after, search }: { after?: string; search?: string } = {}) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const pages = await prisma.brandSite.findMany({
    orderBy: { id: "desc" },
    select: { ...details, id: true, previewKey: true },
    take: PAGE_SIZE,
    where: {
      id: after ? { lt: after } : undefined,
      organization: search
        ? {
            OR: [
              { domain: { contains: search.toLowerCase() } },
              { slug: { contains: search.toLowerCase() } },
              { name: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
    },
  });

  return {
    pages: pages.map((page) => ({
      ...page,
      previewKey: page.claimedAt || page.removedAt ? null : page.previewKey,
    })),
    status: "ready" as const,
  };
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
    await finishRemoval(result.brandDomain.id);
  }

  return { status: "removed" as const };
}
