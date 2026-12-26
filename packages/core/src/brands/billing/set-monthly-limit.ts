import "server-only";
import { getBrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { toCents, toMicros } from "./_utils/bill-amounts";
import { readBillTerms } from "./_utils/bill-terms";
import { lockBill } from "./_utils/lock-bill";
import { noteNewLimit } from "./_utils/note-new-limit";
import { MONTHLY_LIMIT_CENTS } from "./limit-contract";
import { resumeCompanyWork } from "./resume-company-work";

/**
 * The most the whole monthly bill may reach, the subscription included; null takes the limit away.
 * What learners already started goes on.
 */
export const setMonthlyLimit = defineApprovedAction({
  input: z.strictObject({
    limitCents: z.int().min(MONTHLY_LIMIT_CENTS.min).max(MONTHLY_LIMIT_CENTS.max).nullable(),
  }),
  passkey: "fromTools",
  async read({ organizationId }, { limitCents }) {
    const { limitMicros } = await readBillTerms(db, organizationId);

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
    await db.transaction(async (tx) => {
      await lockBill(tx, organizationId);
      const limit = limitCents === null ? null : toMicros(limitCents);

      foundRow(
        await tx
          .update(tables.brandSites)
          .set({ monthlyLimitMicros: limit })
          .where(eq(tables.brandSites.organizationId, organizationId))
          .returning({ id: tables.brandSites.id }),
      );

      await noteNewLimit(tx, { now: new Date(), organizationId });
    });

    await resumeCompanyWork(organizationId);
    return { status: "done" };
  },
});
