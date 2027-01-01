import "server-only";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { db, getAddressWhere } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal, getBrandToolActor } from "../_utils/brand-actor";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandCapability, type CapabilityRefusal } from "./define-capability";

/** An id no company has, so an unknown name is refused exactly like someone else's company. */
const NO_COMPANY = "00000000-0000-0000-0000-000000000000";

export type RunRefusal =
  | BrandRefusal
  | (Exclude<CapabilityRefusal, { status: "subscriptionNeeded" }> & { reviewUrl?: string })
  | { billingUrl: string; status: "subscriptionNeeded" };

export type RunResult = RunRefusal | { data: unknown; status: "ok" };

async function findCompanyId(company: string): Promise<string> {
  const slug = company.toLowerCase();

  if (isUuid(company)) {
    return company;
  }

  const found = await db.query.organizations.findFirst({ where: getAddressWhere(slug) });
  return found?.id ?? NO_COMPANY;
}

/**
 * The one way in for a company's AI tools. The person, their company, role and plan are checked
 * before the input is even read, so a capability can't forget to.
 */
export async function runBrandCapability({
  capability,
  company,
  input,
}: {
  capability: BrandCapability;
  /** Its slug or id. A connection made for one company may leave it out. */
  company?: string;
  input: unknown;
}): Promise<RunResult> {
  const { effect, name, open, role, run } = capability;
  const toolScope = effect === "read" ? BRAND_READ_SCOPE : BRAND_PROPOSE_SCOPE;
  const organizationId = company && (await findCompanyId(company));
  const actor = await getBrandToolActor({ organizationId, role, toolScope });

  if (actor.status !== "ready") {
    return actor;
  }

  const { slug, userId } = actor;

  const planNeeded = {
    billingUrl: siteUrl({ path: DASHBOARD_PATHS.billing, slug }),
    status: "subscriptionNeeded",
  } as const;

  if (!open && !(await findBrandSubscription({ organizationId: actor.organizationId }))) {
    return planNeeded;
  }

  const result = await run(actor, input);

  logInfo(
    JSON.stringify({
      capability: name,
      clientId: actor.clientId,
      event: "brand.capability",
      organizationId: actor.organizationId,
      outcome: result.status,
      userId,
    }),
  );

  if (result.status === "subscriptionNeeded") {
    return planNeeded;
  }

  return result.status === "tooManyWaiting"
    ? { ...result, reviewUrl: siteUrl({ path: DASHBOARD_PATHS.changes, slug }) }
    : result;
}
