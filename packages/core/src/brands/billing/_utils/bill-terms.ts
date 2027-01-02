import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TransactionClient, foundRow } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type AiCeiling, readAiCeilings } from "../../../teams/money/_utils/ai-ceiling";
import { listTeamsBillSettings } from "../../../teams/money/_utils/teams-bill-settings";
import { CHAT_HOLD_MICROS, TEAMS_PLAN } from "../../../teams/money/_utils/teams-plan";
import { NEW_LESSON_MICROS, SUBSCRIPTION_MICROS } from "./bill-amounts";
import { COMPANY_PLAN } from "./company-plan";

export type BillTerms = {
  /** Ours, on a company that never paid a bill. Null for brands, whose first month is paid at checkout. */
  ceiling: AiCeiling | null;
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
  /** The calendar its days are counted on. */
  timeZone: string;
};

function toBrandTerms(limitMicros: bigint | null): BillTerms {
  return {
    ceiling: null,
    currency: DEFAULT_CURRENCY,
    fixedMicros: SUBSCRIPTION_MICROS,
    limitMicros,
    planName: COMPANY_PLAN.name,
    product: "brands",
    startMicros: NEW_LESSON_MICROS,
    timeZone: "UTC",
  };
}

type Settings = Pick<
  Awaited<ReturnType<typeof listTeamsBillSettings>>[number],
  "aiLimitMicros" | "country" | "currency" | "timeZone"
>;

/** What's left of a deleted company is the bills it had. It has no day of any plan, so nothing new is counted in these. */
const DELETED: Settings = { aiLimitMicros: 0n, country: "US", currency: null, timeZone: "UTC" };

function toTeamsTerms(company: Settings, ceiling: AiCeiling | null): BillTerms {
  const { aiLimitMicros, country, currency, timeZone } = company;

  return {
    ceiling,
    currency: currency ?? getBillCurrency(country),
    fixedMicros: 0n,
    limitMicros: aiLimitMicros,
    planName: TEAMS_PLAN.name,
    product: "teams",
    startMicros: BigInt(CHAT_HOLD_MICROS),
    timeZone,
  };
}

export async function listBillTerms(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<Map<string, BillTerms>> {
  const ids = [...organizationIds];

  const [organizations, sites, teams] = await Promise.all([
    db.query.organizations.findMany({
      columns: { id: true, kind: true },
      where: { id: { in: [...ids] } },
    }),
    db.query.brandSites.findMany({
      columns: { monthlyLimitMicros: true, organizationId: true },
      where: { organizationId: { in: [...ids] } },
    }),
    listTeamsBillSettings(db, ids),
  ]);

  const limits = new Map(sites.map((site) => [site.organizationId, site.monthlyLimitMicros]));

  const ceilings = await readAiCeilings(db, teams);

  const ofTeams = new Map(
    teams.map((company) => {
      const { organizationId } = company;
      return [organizationId, toTeamsTerms(company, ceilings.get(organizationId) ?? null)] as const;
    }),
  );

  // No plan takes its terms from a guess: what each one is says whose they are.
  return new Map(
    organizations.map(({ id, kind }) => [
      id,
      kind === "teams"
        ? (ofTeams.get(id) ?? toTeamsTerms(DELETED, null))
        : toBrandTerms(limits.get(id) ?? null),
    ]),
  );
}

/** What a company's bill charges and how far it may go. Every sum on a bill starts here. */
export async function readBillTerms(
  db: TransactionClient,
  organizationId: string,
): Promise<BillTerms> {
  const terms = await listBillTerms(db, [organizationId]);
  return foundRow(terms.get(organizationId));
}
