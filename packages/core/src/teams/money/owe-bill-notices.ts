import "server-only";
import { prisma } from "@zoonk/db";
import { oweMessages } from "../messages/owe-message";
import { listOwnerIds, listRunnerIds } from "./_utils/teams-bill-settings";

/**
 * What the owners must hear about a company's bill, once a month each, on the working hours of each of them. Our own
 * ceiling stops the work of whoever runs it, so they hear about that one too.
 */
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
