import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cacheTag } from "next/cache";
import { z } from "zod";
import { brandTeamTag } from "../../cache/tags";
import { addDomain, describeDomain, takeDomainDown } from "../../domains/connect";
import { finishDomain, refreshDomain } from "../../domains/lifecycle";
import { getBrandActor } from "../_utils/brand-actor";
import { type BrandActionProblem, defineBrandAction } from "../approvals/define-brand-action";
import { withTeamLocked } from "../team/lock-team";

/** Any other answer means the page shows something older than what's there. */
const PROBLEMS: Partial<Record<Awaited<ReturnType<typeof addDomain>>, BrandActionProblem>> = {
  invalid: "addressRefused",
  taken: "domainTaken",
};

const gone = { problem: "gone", status: "refused" } as const;

export const connectDomain = defineBrandAction({
  input: z.strictObject({ hostname: z.string() }),
  role: "owner",
  async run({ organizationId }, { hostname }) {
    const added = await withTeamLocked(organizationId, (tx) =>
      addDomain(tx, { hostname, owner: { organizationId } }),
    );

    return added === "added"
      ? { status: "done" }
      : { problem: PROBLEMS[added] ?? "gone", status: "refused" };
  },
});

export const disconnectDomain = defineBrandAction({
  input: z.strictObject({ id: uuidSchema() }),
  role: "owner",
  async run({ organizationId }, { id }) {
    const row = await withTeamLocked(organizationId, (tx) =>
      takeDomainDown(tx, { id, owner: { organizationId } }),
    );

    if (!row) {
      return gone;
    }

    await finishDomain(row);
    return { status: "done" };
  },
});

export async function getBrandDomain(organizationId?: string) {
  "use cache: private";

  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId: companyId } = actor;
  cacheTag(brandTeamTag(companyId));

  return { domain: await describeDomain({ organizationId: companyId }), status: "ready" as const };
}

export async function checkBrandDomain(organizationId?: string) {
  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const domain = await db.query.siteDomains.findFirst({
    where: { organizationId: actor.organizationId },
  });

  return { status: domain ? await refreshDomain(domain.id) : "empty" };
}
