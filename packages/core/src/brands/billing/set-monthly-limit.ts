import "server-only";
import { getBrandAmounts } from "@zoonk/brand-prices/amounts";
import { and, found, prisma } from "@zoonk/db";
import { z } from "zod";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { MICROS_PER_CENT, toCents } from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod, readLimit } from "./_utils/period";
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
    const current = await prisma.transaction((tx) => readLimit(tx, organizationId));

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
    await prisma.transaction(async (tx) => {
      await lockBill(tx, organizationId);
      const limit = limitCents === null ? null : BigInt(limitCents) * BigInt(MICROS_PER_CENT);

      await found(
        tx.orm.public.BrandSite.where({ organizationId }).updateAll({ monthlyLimitMicros: limit }),
      );

      const period = await openPeriod(tx, { now: new Date(), organizationId });

      if (period) {
        await tx.orm.public.BrandBillNotice.where((row) =>
          and(row.kind.in(["limitNear", "limitReached"]), row.periodId.eq(period.id)),
        ).deleteAndCount();

        await noteBill(tx, { limit, period });
      }
    });

    await resumeCompanyWork(organizationId);
    return { status: "done" };
  },
});
