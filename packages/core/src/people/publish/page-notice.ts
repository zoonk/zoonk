import "server-only";
import { deletePagePictures } from "@zoonk/auth/user-blobs";
import { type TransactionClient, db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { after } from "next/server";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { notifyPersonTags } from "../../cache/revalidate-course-content";
import {
  PEOPLE_LIST_CACHE_TAG,
  getCompanyPeopleTag,
  getPersonCacheTag,
  getPersonHostCacheTag,
  getPersonNameCacheTag,
} from "../../cache/tags";
import { oweFollowUps, recordFollowUps } from "../../follow-ups/owe-follow-ups";

/**
 * Everything cached of a person: by who they are, by every name they have or had, by their domain,
 * and every list they can be on. A list may not hold them yet, or they may just have hidden what put
 * them there, so what they hide counts too.
 */
async function readPageTags(userId: string): Promise<string[]> {
  const user = await db.query.users.findFirst({
    columns: { username: true },
    where: { id: userId },
    with: {
      interests: {
        columns: {},
        where: { productId: { isNotNull: true } },
        with: { product: { columns: { organizationId: true } } },
      },
      pastUsernames: { columns: { username: true } },
      profileRoles: { columns: { organizationId: true }, where: { kind: "work" } },
      siteDomain: { columns: { hostname: true } },
    },
  });

  const companies = [
    ...(user?.profileRoles ?? []).map(({ organizationId }) => organizationId),
    ...(user?.interests ?? []).map(({ product }) => product?.organizationId),
  ];

  const names = [user?.username, ...(user?.pastUsernames ?? []).map(({ username }) => username)];

  return [
    PEOPLE_LIST_CACHE_TAG,
    getPersonCacheTag(userId),
    ...new Set(companies.flatMap((id) => (id ? [getCompanyPeopleTag(id)] : []))),
    ...(user?.siteDomain ? [getPersonHostCacheTag(user.siteDomain.hostname)] : []),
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

/** Right after the answer, since the owed notice waits its turn in a queue for seconds. */
function tellOtherApps(userId: string): void {
  after(async () => {
    const { error } = await safeAsync(async () => notifyPersonTags(await readPageTags(userId)));

    if (error) {
      logWarning("The other apps hear of a page's change from its owed notice:", error);
    }
  });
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
  tellOtherApps(userId);
}

/** The same for a page staff took down, whose pictures are deleted too, whatever becomes of it next. */
export async function owePageRemoval(
  tx: TransactionClient,
  { removedAt, userId }: { removedAt: Date; userId: string },
): Promise<void> {
  const input = { picturesBefore: removedAt.toISOString() };
  await oweFollowUps({ db: tx, followUps: [{ input, kind: "expirePersonPage" }], userId });
  tellOtherApps(userId);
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

/**
 * Internal, for the follow-ups workflow, which only the API runs: it alone reaches the pictures'
 * store. Throws until the pictures are gone and every app answers.
 */
export async function deliverPageNotice({
  picturesBefore,
  userId,
}: {
  picturesBefore?: string;
  userId: string;
}): Promise<void> {
  const tags = await readPageTags(userId);
  revalidateCacheTags(tags);

  await Promise.all([
    notifyPersonTags(tags),
    picturesBefore && deletePagePictures(userId, { before: new Date(picturesBefore) }),
  ]);
}
