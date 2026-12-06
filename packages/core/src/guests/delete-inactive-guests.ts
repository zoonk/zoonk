import "server-only";
import { prepareUserBlobDeletion } from "@zoonk/auth/user-blobs";
import { prisma } from "@zoonk/db";
import { anonymizeLearnerRecords } from "@zoonk/db/anonymous-records";
import { lockLearnerPlans } from "@zoonk/db/learner-writes";
import { MS_PER_DAY } from "@zoonk/utils/date";

const GUEST_INACTIVE_DAYS = 30;
const GUEST_BATCH_SIZE = 500;

const SWEEP_TIMEOUT_MS = 120_000;

/** Better Auth refreshes active sessions, so their last update identifies returning guests. */
function getInactiveGuestWhere(now: Date) {
  const cutoff = new Date(now.getTime() - GUEST_INACTIVE_DAYS * MS_PER_DAY);

  return {
    createdAt: { lt: cutoff },
    isAnonymous: true,
    sessions: { none: { updatedAt: { gte: cutoff } } },
  };
}

/**
 * Only guests with a row for a private file have one to delete: a picture, a mind map, an upload
 * or a disputed take whose recording they agreed to send.
 */
async function prepareGuestFileDeletion(guestIds: string[]) {
  const owners = await prisma.user.findMany({
    select: { id: true },
    where: {
      OR: [
        { ownedMediaAssets: { some: {} } },
        { ownedChapters: { some: { mindMap: { imageUrl: { not: null } } } } },
        { sourceUploads: { some: {} } },
        { spokenTakes: { some: { sharedAt: { not: null } } } },
      ],
      id: { in: guestIds },
    },
  });

  return prepareUserBlobDeletion(owners.map(({ id }) => id));
}

/** Deletes one batch; scheduled callers repeat until deleted is zero. Rechecks inactivity atomically to preserve returning guests. */
export async function deleteInactiveGuests(): Promise<{ deleted: number }> {
  const where = getInactiveGuestWhere(new Date());

  const guests = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true },
    take: GUEST_BATCH_SIZE,
    where,
  });

  const guestIds = guests.map((guest) => guest.id);

  if (guestIds.length === 0) {
    return { deleted: 0 };
  }

  const deleteFiles = await prepareGuestFileDeletion(guestIds);

  const count = await prisma.$transaction(
    async (transaction) => {
      await lockLearnerPlans(transaction, { userIds: guestIds });

      // Guest linking takes this same lock before it transfers ownership.
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id = ANY(${guestIds}::uuid[]) AND is_anonymous
        ORDER BY id FOR UPDATE
      `;

      const inactive = await transaction.user.findMany({
        select: { id: true },
        where: { ...where, id: { in: locked.map(({ id }) => id) } },
      });

      const userIds = inactive.map((guest) => guest.id);

      await deleteFiles?.(transaction, userIds);

      await anonymizeLearnerRecords({ emails: [], transaction, userIds });
      const deleted = await transaction.user.deleteMany({ where: { id: { in: userIds } } });

      return deleted.count;
    },
    { timeout: SWEEP_TIMEOUT_MS },
  );

  return { deleted: count };
}
