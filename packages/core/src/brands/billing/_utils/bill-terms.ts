import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { SUBSCRIPTION_MICROS } from "./bill-amounts";
import { COMPANY_PLAN } from "./company-plan";

export type BillTerms = {
  currency: string;
  /** What the plan costs before anything is used. It counts toward the limit. */
  fixedMicros: bigint;
  limitMicros: bigint | null;
  planName: string;
};

function toBrandTerms(limitMicros: bigint | null): BillTerms {
  return {
    currency: DEFAULT_CURRENCY,
    fixedMicros: SUBSCRIPTION_MICROS,
    limitMicros,
    planName: COMPANY_PLAN.name,
  };
}

export async function listBillTerms(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<Map<string, BillTerms>> {
  const sites = await db.brandSite.findMany({
    select: { monthlyLimitMicros: true, organizationId: true },
    where: { organizationId: { in: [...organizationIds] } },
  });

  const limits = new Map(sites.map((site) => [site.organizationId, site.monthlyLimitMicros]));
  return new Map(organizationIds.map((id) => [id, toBrandTerms(limits.get(id) ?? null)]));
}

/** What a company's bill charges and how far it may go. Every sum on a bill starts here. */
export async function readBillTerms(
  db: TransactionClient,
  organizationId: string,
): Promise<BillTerms> {
  const site = await db.brandSite.findUnique({
    select: { monthlyLimitMicros: true },
    where: { organizationId },
  });

  return toBrandTerms(site?.monthlyLimitMicros ?? null);
}
