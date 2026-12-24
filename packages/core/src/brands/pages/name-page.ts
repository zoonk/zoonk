import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma, related } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { checkName, lockNames, moveAddress } from "./address";

/**
 * Gives a company's page an address its own website doesn't spell, after staff checked it's theirs.
 * The one it had goes on opening it.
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
      .include("organization", (organization) => organization.select("domain"))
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

    return { status: "named", tags: await moveAddress({ organizationId, slug, tx }) } as const;
  });

  if (result.status !== "named") {
    return result;
  }

  revalidateCourseContent(result.tags);
  return { status: "named" } as const;
}
