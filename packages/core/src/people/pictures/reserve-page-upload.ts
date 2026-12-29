import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { countOnceToday } from "../../brands/_utils/daily-count";

/** Far more pictures and CVs than anyone filling a page sends in a day. */
const DAILY_UPLOADS = 60;

/** `userId` is the session's. */
export async function reservePageUpload({
  expiresAt,
  userId,
}: {
  expiresAt: Date;
  userId: string;
}) {
  const key = `page-upload:${userId}`;

  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    if (await countOnceToday(tx, { key, limit: DAILY_UPLOADS })) {
      return { expiresAt, recordId: randomUUID(), status: "allowed" as const };
    }

    const first = await tx.query.verifications.findFirst({
      columns: { expiresAt: true },
      orderBy: { expiresAt: "asc" },
      where: { expiresAt: { gt: new Date() }, identifier: key },
    });

    const waitMs = first ? first.expiresAt.getTime() - Date.now() : MS_PER_DAY;
    return { retryAfterSeconds: Math.ceil(waitMs / MS_PER_SECOND), status: "slowDown" as const };
  });
}
