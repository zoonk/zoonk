import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { isAlone } from "../is-alone";

/** About what a press that writes costs, said beside it. */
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
  run: async ({ actor: { organizationId }, db, now }) => {
    const [company, isPaying, alone] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      hasLivePlan(organizationId, { now }),
      isAlone(prisma, organizationId),
    ]);

    const asked = company.currency ?? getBillCurrency(company.country);
    const currency = BILL_CURRENCIES.find((code) => code === asked) ?? "usd";
    const isFree = !isPaying && alone && company.freeTrainingId === null;

    return {
      currency,
      kind:
        (isPaying && ("company" as const)) || (isFree && ("free" as const)) || ("noPlan" as const),
      lessonCents: TEAM_PRICES[currency].lesson,
    };
  },
  tool: false,
});
