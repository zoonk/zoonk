import "server-only";
import { prisma } from "@zoonk/db";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod, readLimit } from "./_utils/period";
import { releaseStaleHolds } from "./holds";

/** Gives back what dead work still holds and records what the owners must hear. */
export async function tidyBill(organizationId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockBill(tx, organizationId);
    const now = new Date();
    const period = await openPeriod(tx, { now, organizationId });

    if (period) {
      const limit = await readLimit(tx, organizationId);
      await noteBill(tx, { limit, period: await releaseStaleHolds(tx, { now, period }) });
    }
  });
}
