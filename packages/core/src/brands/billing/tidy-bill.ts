import "server-only";
import { prisma } from "@zoonk/db";
import { readBillTerms } from "./_utils/bill-terms";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod } from "./_utils/period";
import { isCompanyFull } from "./full-bills";
import { releaseStaleHolds } from "./holds";
import { resumeCompanyWork } from "./resume-company-work";

/**
 * Gives back what dead work still holds, records what the owners must hear, and starts what waited
 * once there's room again, a new month's included.
 */
export async function tidyBill(organizationId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockBill(tx, organizationId);
    const now = new Date();
    const period = await openPeriod(tx, { now, organizationId });

    if (period) {
      const terms = await readBillTerms(tx, organizationId);
      await noteBill(tx, { period: await releaseStaleHolds(tx, { now, period }), terms });
    }
  });

  if (!(await isCompanyFull(organizationId))) {
    await resumeCompanyWork(organizationId);
  }
}
