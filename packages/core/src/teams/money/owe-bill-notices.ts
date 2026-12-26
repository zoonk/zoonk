import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { oweMessages } from "../messages/owe-message";
import { listOwnerIds, listRunnerIds } from "./_utils/teams-bill-settings";

/**
 * Each notice once a month, in the working hours of each owner. Our own ceiling stops the work of whoever
 * runs it, so they hear about that one too.
 */
export async function oweTeamsBillNotices(organizationId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const notices = await tx
      .update(tables.brandBillNotices)
      .set({ sentAt: new Date() })
      .where(
        matching.brandBillNotices({
          period: { closedAt: { isNull: true }, organization: { kind: "teams" }, organizationId },
          sentAt: { isNull: true },
        }),
      )
      .returning();

    if (notices.length === 0) {
      return;
    }

    const [owners, runners] = [
      await listOwnerIds(tx, organizationId),
      await listRunnerIds(tx, organizationId),
    ];

    await Promise.all(
      notices.map(({ kind }) =>
        kind === "ceilingNear" || kind === "ceilingReached"
          ? oweMessages(tx, { about: kind, kind: "ceiling", personIds: runners })
          : oweMessages(tx, { about: kind, kind: "bill", personIds: owners }),
      ),
    );
  });
}
