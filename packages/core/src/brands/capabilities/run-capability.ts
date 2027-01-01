import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import { mapJsonStrings } from "@zoonk/utils/json";
import { logInfo } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyPageUrl } from "../../companies/company-page-url";
import { type CompanyProduct, getToolEditor } from "../../companies/get-company-editor";
import { repairNullCharacters } from "../../library/steps/contract/normalize-step-content";
import { type BrandRefusal } from "../_utils/brand-actor";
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
  | (Exclude<CapabilityRefusal, { status: "subscriptionNeeded" }> & { reviewUrl?: string })
  | { billingUrl: string; product: CompanyProduct; status: "subscriptionNeeded" };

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
  const { effect, name, open, products, role, run } = capability;
  const organizationId = company && (await findCompanyId(company));
  const actor = await getToolEditor({ organizationId, proposes: effect === "propose", role });

  if (actor.status !== "ready") {
    return actor;
  }

  const { product, subscribed, userId } = actor;

  if (!products.includes(product)) {
    return { message: OTHER_PRODUCT[product], status: "notFound" };
  }

  const planNeeded = {
    billingUrl: getCompanyPageUrl(actor, "bill"),
    product,
    status: "subscriptionNeeded",
  } as const;

  if (!open && !subscribed) {
    return planNeeded;
  }

  const result = await run(actor, mapJsonStrings(input, repairNullCharacters));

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
    ? { ...result, reviewUrl: getCompanyPageUrl(actor, "changes") }
    : result;
}
