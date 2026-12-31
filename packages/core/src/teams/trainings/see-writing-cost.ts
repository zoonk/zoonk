import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { db, foundRow } from "@zoonk/db";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { isAlone } from "../is-alone";

/** About what one lesson costs the company, in the currency it's billed in. */
async function readLessonPrice(
  client: CompanyDb,
): Promise<{ currency: (typeof BILL_CURRENCIES)[number]; lessonCents: number }> {
  const company = foundRow(await client.query.teamsCompanies.findFirst());
  const asked = company.currency ?? getBillCurrency(company.country);
  const currency = BILL_CURRENCIES.find((code) => code === asked) ?? "usd";
  return { currency, lessonCents: TEAM_PRICES[currency].lesson };
}

/** About what writing a named course costs, all of it, before anybody presses for it. */
export async function readAbout(client: CompanyDb, lessons: readonly { writing: string }[]) {
  const price = await readLessonPrice(client);
  const count = lessons.filter(({ writing }) => writing === "notStarted").length;
  return { ...price, cents: price.lessonCents * count };
}

export const seeWritingCost = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeWritingCost",
  needs: "writes",
  output: z.object({
    currency: z.enum(BILL_CURRENCIES),
    /** `free`: somebody alone who hasn't used their one course. `noPlan`: nothing new is written. */
    kind: z.enum(["company", "free", "noPlan"]),
    lessonCents: z.int(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now }) => {
    const [company, price, isPaying, alone] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      readLessonPrice(client),
      hasLivePlan(organizationId, { now }),
      isAlone(db, organizationId),
    ]);

    const isFree = !isPaying && alone && company.freeTrainingId === null;

    return {
      ...price,
      kind:
        (isPaying && ("company" as const)) || (isFree && ("free" as const)) || ("noPlan" as const),
    };
  },
  tool: false,
});
