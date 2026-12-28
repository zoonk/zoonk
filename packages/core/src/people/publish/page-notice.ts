import "server-only";
import { deletePagePictures } from "@zoonk/auth/user-blobs";
import { type TransactionClient, db } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { notifyPersonTags } from "../../cache/revalidate-course-content";
import { getPersonCacheTag, getPersonNameCacheTag } from "../../cache/tags";
import { oweFollowUps, recordFollowUps } from "../../follow-ups/owe-follow-ups";

/** Everything cached of a person: by who they are, and by every name they have or had. */
async function readPageTags(userId: string): Promise<string[]> {
  const [user, past] = await Promise.all([
    db.query.users.findFirst({ columns: { username: true }, where: { id: userId } }),
    db.query.pastUsernames.findMany({ columns: { username: true }, where: { userId } }),
  ]);

  const names = [user?.username, ...past.map(({ username }) => username)];

  return [
    getPersonCacheTag(userId),
    ...names.flatMap((username) => (username ? [getPersonNameCacheTag(username)] : [])),
  ];
}

/** The same for an account about to close, whose rows won't say it later. None without a public page. */
export async function readPublicPageTags(userId: string): Promise<string[]> {
  const profile = await db.query.profiles.findFirst({
    columns: { userId: true },
    where: { publishedAt: { isNotNull: true }, userId },
  });

  return profile ? readPageTags(userId) : [];
}

/**
 * Call it in the transaction of every write that changes what others see. The other apps are told
 * until they answer, so what someone took back never stays up because one of them was down.
 */
export async function owePageNotice(
  tx: TransactionClient,
  { userId }: { userId: string },
): Promise<void> {
  await oweFollowUps({ db: tx, followUps: [{ input: {}, kind: "expirePersonPage" }], userId });
}

/**
 * For a write somebody else's transaction makes, such as Better Auth's: owed before it, so a crash in
 * between leaves the notice for the daily sweep. `owePageNotice` after it starts the delivery.
 */
export async function recordPageNotice(userId: string): Promise<void> {
  await recordFollowUps({ followUps: [{ input: {}, kind: "expirePersonPage" }], userId });
}

/** The same for a write that may touch someone with no public page, such as a ban or a new name. */
export async function owePageNoticeIfPublic(
  tx: TransactionClient,
  { userId }: { userId: string },
): Promise<void> {
  const profile = await tx.query.profiles.findFirst({
    columns: { userId: true },
    where: { publishedAt: { isNotNull: true }, userId },
  });

  if (profile) {
    await owePageNotice(tx, { userId });
  }
}

/** The app that wrote shows it at once. Call it after the write commits. */
export async function expirePage({ userId }: { userId: string }): Promise<void> {
  revalidateCacheTags(await readPageTags(userId));
}

/** The pictures a page had when staff took it down. Its owner may add others, which stay. */
async function deleteRemovedPictures(userId: string): Promise<void> {
  const profile = await db.query.profiles.findFirst({
    columns: { removedAt: true },
    where: { removedAt: { isNotNull: true }, userId },
  });

  if (profile?.removedAt) {
    await deletePagePictures(userId, { before: profile.removedAt });
  }
}

/**
 * Internal, for the follow-ups workflow, which only the API runs: it alone reaches the pictures'
 * store. Throws until the pictures are gone and every app answers.
 */
export async function deliverPageNotice(userId: string): Promise<void> {
  const tags = await readPageTags(userId);
  revalidateCacheTags(tags);
  await Promise.all([notifyPersonTags(tags), deleteRemovedPictures(userId)]);
}
