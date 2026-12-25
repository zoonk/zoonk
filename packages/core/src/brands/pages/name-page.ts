import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db } from "@zoonk/db";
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

  const result = await db.transaction(async (tx) => {
    await lockNames(tx);

    const site = await tx.query.brandSites.findFirst({
      where: { organizationId, removedAt: { isNull: true } },
      with: { organization: { columns: { domain: true } } },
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

    return { status: "named", tags: await moveAddress({ organizationId, slug, tx }) } as const;
  });

  if (result.status !== "named") {
    return result;
  }

  revalidateCourseContent(result.tags);
  return { status: "named" } as const;
}
