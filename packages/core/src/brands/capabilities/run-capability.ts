import "server-only";
import { prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { type CompanyProduct, getToolEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "../_utils/brand-actor";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { type BrandCapability, type CapabilityRefusal } from "./define-capability";

/** An id no company has, so an unknown name is refused exactly like someone else's company. */
const NO_COMPANY = "00000000-0000-0000-0000-000000000000";

/** Said by name, since an AI connected to one kind of company may be asked for what only the other has. */
const OTHER_PRODUCT: Record<CompanyProduct, string> = {
  brands: "That's for a company that trains its own people. This one is a public page.",
  teams: "That's for a company's public page. This one trains its own people.",
};

export type RunRefusal =
  | BrandRefusal
  | (CapabilityRefusal & { reviewUrl?: string })
  | { billingUrl: string; status: "subscriptionNeeded" };

export type RunResult = RunRefusal | { data: unknown; status: "ok" };

async function findCompanyId(company: string): Promise<string> {
  const slug = company.toLowerCase();

  if (isUuid(company)) {
    return company;
  }

  const found = await prisma.organization.findUnique({ where: { slug } });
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
  const { effect, name, open, products, role, run } = capability;
  const organizationId = company && (await findCompanyId(company));
  const actor = await getToolEditor({ organizationId, proposes: effect === "propose", role });

  if (actor.status !== "ready") {
    return actor;
  }

  const { product, slug, subscribed, userId } = actor;

  if (!products.includes(product)) {
    return { message: OTHER_PRODUCT[product], status: "notFound" };
  }

  if (!open && !subscribed) {
    return {
      billingUrl: siteUrl({ path: DASHBOARD_PATHS.billing, slug }),
      status: "subscriptionNeeded",
    };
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

  return result.status === "tooManyWaiting"
    ? { ...result, reviewUrl: siteUrl({ path: DASHBOARD_PATHS.changes, slug }) }
    : result;
}
