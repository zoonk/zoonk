import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { listTeamsBillSettings } from "../../../teams/money/_utils/teams-bill-settings";
import { CHAT_HOLD_MICROS, TEAMS_PLAN } from "../../../teams/money/_utils/teams-plan";
import { NEW_LESSON_MICROS, SUBSCRIPTION_MICROS } from "./bill-amounts";
import { COMPANY_PLAN } from "./company-plan";

export type BillTerms = {
  /** Its country's, fixed by its first plan. */
  currency: string;
  /** What the plan costs before anything is used, in dollars. It counts toward the limit. */
  fixedMicros: bigint;
  /** In `currency`. */
  limitMicros: bigint | null;
  planName: string;
  product: "brands" | "teams";
  /** In dollars, the room without which nothing new starts. */
  startMicros: bigint;
};

function toBrandTerms(limitMicros: bigint | null): BillTerms {
  return {
    currency: DEFAULT_CURRENCY,
    fixedMicros: SUBSCRIPTION_MICROS,
    limitMicros,
    planName: COMPANY_PLAN.name,
    product: "brands",
    startMicros: NEW_LESSON_MICROS,
  };
}

function toTeamsTerms({
  aiLimitMicros,
  country,
  currency,
}: {
  aiLimitMicros: bigint | null;
  country: string;
  currency: string | null;
}): BillTerms {
  return {
    currency: currency ?? getBillCurrency(country),
    fixedMicros: 0n,
    limitMicros: aiLimitMicros,
    planName: TEAMS_PLAN.name,
    product: "teams",
    startMicros: BigInt(CHAT_HOLD_MICROS),
  };
}

export async function listBillTerms(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<Map<string, BillTerms>> {
  const ids = [...organizationIds];

  const [sites, teams] = await Promise.all([
    db.brandSite.findMany({
      select: { monthlyLimitMicros: true, organizationId: true },
      where: { organizationId: { in: ids } },
    }),
    listTeamsBillSettings(db, ids),
  ]);

  const limits = new Map(sites.map((site) => [site.organizationId, site.monthlyLimitMicros]));
  const settings = new Map(teams.map((company) => [company.organizationId, company]));

  return new Map(
    ids.map((id) => {
      const team = settings.get(id);
      return [id, team ? toTeamsTerms(team) : toBrandTerms(limits.get(id) ?? null)];
    }),
  );
}

/** What a company's bill charges and how far it may go. Every sum on a bill starts here. */
export async function readBillTerms(
  db: TransactionClient,
  organizationId: string,
): Promise<BillTerms> {
  const terms = await listBillTerms(db, [organizationId]);
  return terms.get(organizationId) ?? toBrandTerms(null);
}
