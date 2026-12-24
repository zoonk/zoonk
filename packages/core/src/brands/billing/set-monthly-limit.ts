import "server-only";
import { getBrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { MICROS_PER_CENT, toCents } from "./_utils/bill-amounts";
import { readBillTerms } from "./_utils/bill-terms";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod } from "./_utils/period";
import { MONTHLY_LIMIT_CENTS } from "./limit-contract";
import { resumeCompanyWork } from "./resume-company-work";

/**
 * The most the whole monthly bill may reach, the subscription included; null takes the limit away.
 * What learners already started goes on. A new limit is a new line to cross, so the owners hear
 * about it again.
 */
export const setMonthlyLimit = defineApprovedAction({
  input: z.strictObject({
    limitCents: z.int().min(MONTHLY_LIMIT_CENTS.min).max(MONTHLY_LIMIT_CENTS.max).nullable(),
  }),
  passkey: "fromTools",
  async read({ organizationId }, { limitCents }) {
    const { limitMicros } = await readBillTerms(prisma, organizationId);

    return {
      details: {
        fromCents: limitMicros === null ? null : toCents(limitMicros),
        prices: getBrandAmounts(),
        toCents: limitCents,
      },
      status: "ready",
    };
  },
  returnPath: DASHBOARD_PATHS.billing,
  role: "owner",
  async run({ organizationId }, { limitCents }) {
    await prisma.$transaction(async (tx) => {
      await lockBill(tx, organizationId);
      const limit = limitCents === null ? null : BigInt(limitCents) * BigInt(MICROS_PER_CENT);

      await tx.brandSite.update({ data: { monthlyLimitMicros: limit }, where: { organizationId } });

      const period = await openPeriod(tx, { now: new Date(), organizationId });

      if (period) {
        await tx.brandBillNotice.deleteMany({
          where: { kind: { in: ["limitNear", "limitReached"] }, periodId: period.id },
        });

        await noteBill(tx, { period, terms: await readBillTerms(tx, organizationId) });
      }
    });

    await resumeCompanyWork(organizationId);
    return { status: "done" };
  },
});
