import "server-only";
import { prepareUserBlobDeletion } from "@zoonk/auth/user-blobs";
import { type Filter, and, or, prisma, queryRows, sql } from "@zoonk/db";
import { anonymizeLearnerRecords } from "@zoonk/db/anonymous-records";
import { lockLearnerPlans } from "@zoonk/db/learner-writes";
import { MS_PER_DAY } from "@zoonk/utils/date";

const GUEST_INACTIVE_DAYS = 30;
const GUEST_BATCH_SIZE = 500;

const SWEEP_TIMEOUT_MS = 120_000;

/** Better Auth refreshes active sessions, so their last update identifies returning guests. */
function getInactiveGuestWhere(now: Date): Filter<"User"> {
  const cutoff = new Date(now.getTime() - GUEST_INACTIVE_DAYS * MS_PER_DAY);

  return (user) =>
    and(
      user.createdAt.lt(cutoff),
      user.isAnonymous.eq(true),
      user.sessions.none((session) => session.updatedAt.gte(cutoff)),
    );
}

/**
 * Only guests with a row for a private file have one to delete: a picture, a mind map, an upload
 * or a disputed take whose recording they agreed to send.
 */
async function prepareGuestFileDeletion(guestIds: string[]) {
  const owners = await prisma.orm.public.User.where((row) =>
    and(
      or(
        row.ownedMediaAssets.some(),
        row.ownedChapters.some((ownedChapter) =>
          ownedChapter.mindMap.some((mindMap) => mindMap.imageUrl.isNotNull()),
        ),
        row.sourceUploads.some(),
        row.spokenTakes.some((spokenTake) => spokenTake.sharedAt.isNotNull()),
      ),
      row.id.in(guestIds),
    ),
  )
    .select("id")
    .all();

  return prepareUserBlobDeletion(owners.map(({ id }) => id));
}

/** Deletes one batch; scheduled callers repeat until deleted is zero. Rechecks inactivity atomically to preserve returning guests. */
export async function deleteInactiveGuests(): Promise<{ deleted: number }> {
  const where = getInactiveGuestWhere(new Date());

  const guests = await prisma.orm.public.User.where(where)
    .orderBy((row) => row.createdAt.asc())
    .limit(GUEST_BATCH_SIZE)
    .select("id")
    .all();

  const guestIds = guests.map((guest) => guest.id);

  if (guestIds.length === 0) {
    return { deleted: 0 };
  }

  const deleteFiles = await prepareGuestFileDeletion(guestIds);

  const count = await prisma.transaction(
    async (transaction) => {
      await lockLearnerPlans(transaction, { userIds: guestIds });

      // Guest linking takes this same lock before it transfers ownership.
      const locked = await queryRows(
        sql`
        SELECT id FROM users WHERE id = ANY(${guestIds}::uuid[]) AND is_anonymous
        ORDER BY id FOR UPDATE
      `,
        { id: "pg/text@1" },
        transaction,
      );

      const inactive = await transaction.orm.public.User.where(where)
        .where((row) => row.id.in(locked.map(({ id }) => id)))
        .select("id")
        .all();

      const userIds = inactive.map((guest) => guest.id);

      await deleteFiles?.(transaction, userIds);

      await anonymizeLearnerRecords({ emails: [], transaction, userIds });

      const deleted = await transaction.orm.public.User.where((row) =>
        row.id.in(userIds),
      ).deleteAndCount();

      return deleted;
    },
    { timeout: SWEEP_TIMEOUT_MS },
  );

  return { deleted: count };
}
