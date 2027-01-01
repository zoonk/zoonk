import "server-only";
import { db } from "@zoonk/db";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod, readLimit } from "./_utils/period";
import { isCompanyFull } from "./full-bills";
import { releaseStaleHolds } from "./holds";
import { resumeCompanyWork } from "./resume-company-work";

/**
 * Gives back what dead work still holds, records what the owners must hear, and starts what waited
 * once there's room again, a new month's included. Without a plan it goes on waiting.
 */
export async function tidyBill(organizationId: string): Promise<void> {
  const isPaying = await db.transaction(async (tx) => {
    await lockBill(tx, organizationId);
    const now = new Date();
    const period = await openPeriod(tx, { now, organizationId });

    if (period) {
      const limit = await readLimit(tx, organizationId);
      await noteBill(tx, { limit, period: await releaseStaleHolds(tx, { now, period }) });
    }

    return period !== null;
  });

  if (isPaying && !(await isCompanyFull(organizationId))) {
    await resumeCompanyWork(organizationId);
  }
}
