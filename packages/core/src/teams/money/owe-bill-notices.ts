import "server-only";
import { prisma } from "@zoonk/db";
import { oweMessages } from "../messages/owe-message";
import { listOwnerIds } from "./_utils/teams-bill-settings";

/** What the owners must hear about a company's bill, once a month each, on the working hours of each of them. */
export async function oweTeamsBillNotices(organizationId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const notices = await tx.brandBillNotice.updateManyAndReturn({
      data: { sentAt: new Date() },
      where: {
        period: { closedAt: null, organization: { kind: "teams" }, organizationId },
        sentAt: null,
      },
    });

    if (notices.length === 0) {
      return;
    }

    const personIds = await listOwnerIds(tx, organizationId);

    await Promise.all(
      notices.map(({ kind }) => oweMessages(tx, { about: kind, kind: "bill", personIds })),
    );
  });
}
