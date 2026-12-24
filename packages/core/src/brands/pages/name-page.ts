import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { found, prisma, related } from "@zoonk/db";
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

  const result = await prisma.transaction(async (tx) => {
    await lockNames(tx);

    const site = await tx.orm.public.BrandSite.where({ organizationId, removedAt: null })
      .include("organization", (organization) => organization.select("domain", "slug"))
      .first();

    if (!site) {
      return { status: "notFound" } as const;
    }

    const company = related(site.organization);

    const name = await checkName({
      domain: company.domain,
      organizationId,
      proven: true,
      slug,
      tx,
    });

    if (name !== "available") {
      return { status: name } as const;
    }

    const moved = await makeWay({ organizationId, slug, tx });
    await found(tx.orm.public.Organization.where({ id: organizationId }).updateAll({ slug }));
    return { before: company.slug, moved, status: "named" } as const;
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
