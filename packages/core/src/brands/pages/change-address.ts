import "server-only";
import { db, foundRow } from "@zoonk/db";
import { z } from "zod";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type BrandActor } from "../_utils/brand-actor";
import { type BrandActionProblem, defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { isStillOwner, lockTeam } from "../team/lock-team";
import { type AddressOwner, checkAddress, lockNames, moveAddress } from "./address";

const MAX_LABEL = 63;

/** The part before `.zoonk.app`, as a person or their tool typed it. */
export const addressSchema = z.string().trim().toLowerCase().min(1).max(MAX_LABEL);

const PROBLEMS = {
  full: "addressesFull",
  limited: "tooManyAddresses",
  refused: "gone",
  reserved: "addressRefused",
  taken: "addressTaken",
  // Its verdict ran out while the request waited.
  unchecked: "gone",
} as const satisfies Record<string, BrandActionProblem>;

export function refuseAddress(status: keyof typeof PROBLEMS) {
  return { problem: PROBLEMS[status], status: "refused" } as const;
}

export async function readAddressOwner({
  organizationId,
}: Pick<BrandActor, "organizationId">): Promise<AddressOwner | null> {
  const company = await db.query.organizations.findFirst({
    columns: { domain: true, name: true },
    where: { id: organizationId },
  });

  return company?.domain ? { domain: company.domain, name: company.name, organizationId } : null;
}

/** Whoever changes it goes on at the new address, where a sign-in that knows the browser is needed. */
function toNewAddress(slug: string) {
  const query = new URLSearchParams({ next: DASHBOARD_PATHS.domain });
  return siteUrl({ path: `/login?${query.toString()}`, slug });
}

/** Moves a company's page to the address its owner picked. The one it had goes on opening it. */
export const changeAddress = defineApprovedAction({
  input: z.strictObject({ slug: addressSchema }),
  passkey: "fromTools",
  async read(actor, { slug }) {
    const owner = await readAddressOwner(actor);

    if (!owner || slug === actor.slug) {
      return refuseAddress("refused");
    }

    const status = await checkAddress({ owner, slug, tx: db });

    return status === "available"
      ? { details: { from: actor.slug, to: slug }, status: "ready" }
      : refuseAddress(status);
  },
  returnPath: DASHBOARD_PATHS.domain,
  role: "owner",
  async run(actor, { slug }) {
    const { organizationId } = actor;
    const owner = await readAddressOwner(actor);

    if (!owner) {
      return refuseAddress("refused");
    }

    const result = await db.transaction(async (tx) => {
      await lockNames(tx);
      await lockTeam(tx, organizationId);

      // Two changes at once both start from the address it had: the second reads again.
      const current = foundRow(
        await tx.query.organizations.findFirst({ where: { id: organizationId } }),
      );

      if (current.slug !== actor.slug || !(await isStillOwner(tx, actor))) {
        return refuseAddress("refused");
      }

      const status = await checkAddress({ owner, slug, tx });

      return status === "available"
        ? { status: "moved" as const, tags: await moveAddress({ organizationId, slug, tx }) }
        : refuseAddress(status);
    });

    if (result.status === "refused") {
      return result;
    }

    revalidateCourseContent(result.tags);
    return { returnTo: toNewAddress(slug), status: "done" };
  },
});
