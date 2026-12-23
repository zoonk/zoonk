import "server-only";
import { getBrandAmounts } from "@zoonk/brand-prices/amounts";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { MICROS_PER_CENT, toCents } from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod, readLimit } from "./_utils/period";
import { resumeCompanyWork } from "./resume-company-work";

/** The column holds a 64-bit count of micros, so this is every amount it can store. */
const MAX_LIMIT_CENTS = Number((2n ** 63n - 1n) / BigInt(MICROS_PER_CENT));

/**
 * The most the whole monthly bill may reach, the subscription included; null takes the limit away.
 * What learners already started goes on. A new limit is a new line to cross, so the owners hear
 * about it again.
 */
export const setMonthlyLimit = defineBrandAction({
  input: z.strictObject({ limitCents: z.int().positive().max(MAX_LIMIT_CENTS).nullable() }),
  async read({ organizationId }, { limitCents }) {
    const current = await prisma.$transaction((tx) => readLimit(tx, organizationId));

    return {
      details: {
        fromCents: current === null ? null : toCents(current),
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

        await noteBill(tx, { limit, period });
      }
    });

    await resumeCompanyWork(organizationId);
    return { status: "done" };
  },
});
