import "server-only";
import { prepareUserBlobDeletion } from "@zoonk/auth/user-blobs";
import { type Filter, db, matching, sql, tables } from "@zoonk/db";
import { anonymizeLearnerRecords, forgetCompanyPeople } from "@zoonk/db/anonymous-records";
import { lockLearnerPlans } from "@zoonk/db/learner-writes";
import { MS_PER_DAY } from "@zoonk/utils/date";

const GUEST_INACTIVE_DAYS = 30;
const GUEST_BATCH_SIZE = 500;

const SWEEP_TIMEOUT_MS = 120_000;

/** Better Auth refreshes active sessions, so their last update identifies returning guests. */
function getInactiveGuestWhere(now: Date) {
  const cutoff = new Date(now.getTime() - GUEST_INACTIVE_DAYS * MS_PER_DAY);

  return {
    NOT: { sessions: { updatedAt: { gte: cutoff } } },
    createdAt: { lt: cutoff },
    isAnonymous: true,
  } satisfies Filter<"users">;
}

/**
 * Only guests with a row for a private file have one to delete: a picture, a mind map, an upload
 * or a disputed take whose recording they agreed to send.
 */
async function prepareGuestFileDeletion(guestIds: string[]) {
  const owners = await db.query.users.findMany({
    columns: { id: true },
    where: {
      OR: [
        { ownedMediaAssets: true },
        { ownedChapters: { mindMap: { imageUrl: { isNotNull: true } } } },
        { sourceUploads: true },
        { spokenTakes: { sharedAt: { isNotNull: true } } },
      ],
      id: { in: [...guestIds] },
    },
  });

  return prepareUserBlobDeletion(owners.map(({ id }) => id));
}

/** Deletes one batch; scheduled callers repeat until deleted is zero. Rechecks inactivity atomically to preserve returning guests. */
export async function deleteInactiveGuests(): Promise<{ deleted: number }> {
  const where = getInactiveGuestWhere(new Date());

  const guests = await db.query.users.findMany({
    columns: { id: true },
    limit: GUEST_BATCH_SIZE,
    orderBy: { createdAt: "asc" },
    where,
  });

  const guestIds = guests.map((guest) => guest.id);

  if (guestIds.length === 0) {
    return { deleted: 0 };
  }

  const deleteFiles = await prepareGuestFileDeletion(guestIds);

  const count = await db.transaction(
    async (transaction) => {
      await lockLearnerPlans(transaction, { userIds: guestIds });

      // Guest linking takes this same lock before it transfers ownership.
      const locked = (
        await transaction.execute<{ id: string }>(sql`
        SELECT id FROM users WHERE id = ANY(${sql.param(guestIds)}::uuid[]) AND is_anonymous
        ORDER BY id FOR UPDATE
      `)
      ).rows;

      const inactive = await transaction.query.users.findMany({
        columns: { id: true },
        where: { ...where, id: { in: locked.map(({ id }) => id) } },
      });

      const userIds = inactive.map((guest) => guest.id);

      await deleteFiles?.(transaction, userIds);

      await anonymizeLearnerRecords({ emails: [], transaction, userIds });
      await forgetCompanyPeople(transaction, userIds);

      const deleted = await transaction
        .delete(tables.users)
        .where(matching.users({ id: { in: [...userIds] } }));

      return deleted.rowCount ?? 0;
    },
    { timeoutMs: SWEEP_TIMEOUT_MS },
  );

  return { deleted: count };
}
