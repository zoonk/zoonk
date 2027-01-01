import "server-only";
import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import { lockBill } from "../billing/_utils/lock-bill";
import { billPageFinish } from "../billing/charges";

/**
 * Saves a person's first finish of a lesson on a company's page, for someone who agreed that the
 * company sees their progress, and bills it in the same write. An app only claims a finish, so we
 * must have seen them open it by `openedBy`, unless one press reads it all. A repeat finds it saved,
 * so it's never billed twice, nor later when the company couldn't pay at first. The bill's lock comes
 * first: a page that changes hands takes it before it puts agreements away, so nobody is named to a
 * team they never agreed with.
 */
export async function savePageFinish(
  tx: TransactionClient,
  {
    lessonId,
    lessonTitle,
    now,
    openedBy,
    organizationId,
    userId,
  }: {
    lessonId: string;
    lessonTitle: string;
    now: Date;
    openedBy: Date | null;
    organizationId: string;
    userId: string;
  },
): Promise<void> {
  await lockBill(tx, organizationId);

  const agreed = await tx.query.brandPeople.findFirst({
    columns: { userId: true },
    where: {
      consentedAt: { isNotNull: true },
      organizationId,
      userId,
      ...(openedBy && { lessonOpenedAt: { lte: openedBy }, openLessonId: lessonId }),
    },
  });

  if (!agreed) {
    return;
  }

  const [saved] = await tx
    .insert(tables.brandFinishes)
    .values({ finishedAt: now, lessonId, lessonTitle, organizationId, userId })
    .onConflictDoNothing()
    .returning({ lessonId: tables.brandFinishes.lessonId });

  if (saved && (await billPageFinish(tx, { lessonId, now, organizationId, userId }))) {
    await tx
      .update(tables.brandFinishes)
      .set({ billed: true })
      .where(matching.brandFinishes({ lessonId, userId }))
      .returning()
      .then(foundRow);
  }
}
