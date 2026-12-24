import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { checkName, lockNames, makeWay } from "./address";

/**
 * Gives a company's page an address its own website doesn't spell, after staff checked it's theirs.
 * The one it had opens nothing from then on.
 */
export async function nameBrandPage({
  approval,
  organizationId,
  slug,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
  slug: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "nameBrandPage", organizationId, slug },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockNames(tx);

    const site = await tx.brandSite.findUnique({
      include: { organization: { select: { domain: true, slug: true } } },
      where: { organizationId, removedAt: null },
    });

    if (!site) {
      return { status: "notFound" } as const;
    }

    const name = await checkName({
      domain: site.organization.domain,
      organizationId,
      proven: true,
      slug,
      tx,
    });

    if (name !== "available") {
      return { status: name } as const;
    }

    const moved = await makeWay({ organizationId, slug, tx });
    await tx.organization.update({ data: { slug }, where: { id: organizationId } });
    return { before: site.organization.slug, moved, status: "named" } as const;
  });

  if (result.status !== "named") {
    return result;
  }

  revalidateCourseContent([
    ...sitePageTags(organizationId),
    siteHostTag(`${result.before}.zoonk.app`),
    siteHostTag(`${slug}.zoonk.app`),
    ...result.moved.flatMap((page) => [
      ...sitePageTags(page.id),
      siteHostTag(`${page.slug}.zoonk.app`),
    ]),
  ]);

  return { status: "named" } as const;
}
