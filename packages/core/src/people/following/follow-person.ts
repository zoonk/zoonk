import "server-only";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { db, matching, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getFollowedPeopleCacheTag, getPersonCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { loadPublicPage } from "../public/_utils/public-page";
import { findHiddenIds } from "../safety/hidden-people";

export type FollowPersonResult = { status: "notFound" | "ready" | "unauthorized" };

/** Whose page it is, for a reader who may open it. */
async function findPerson({ readerId, username }: { readerId: string; username: string }) {
  const [page, hidden] = await Promise.all([loadPublicPage(username), findHiddenIds(readerId)]);
  return page && !hidden.has(page.userId) ? page.userId : null;
}

export type PersonTie =
  | { following: boolean; isOwn: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * What a reader is to somebody whose public page they opened. `notFound` when one of the two blocked
 * the other: the page everyone else shares isn't there for this reader.
 */
export async function getPersonTie(username: string): Promise<PersonTie> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const readerId = session.user.id;
  cacheTag(getFollowedPeopleCacheTag(readerId));

  const personId = await findPerson({ readerId, username });

  if (!personId) {
    return { status: "notFound" };
  }

  cacheTag(getPersonCacheTag(personId));

  const follow = await db.query.follows.findFirst({
    columns: { id: true },
    where: { personId, userId: readerId },
  });

  return { following: follow !== undefined, isOwn: personId === readerId, status: "ready" };
}

/** Nobody is told, and the person doesn't see who. */
export async function followPerson(username: string): Promise<FollowPersonResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const personId = await findPerson({ readerId: userId, username });

  if (!personId || personId === userId) {
    return { status: "notFound" };
  }

  await db.insert(tables.follows).values({ personId, userId }).onConflictDoNothing();
  revalidateCacheTags([getFollowedPeopleCacheTag(userId)]);
  return { status: "ready" };
}

function followOf({ userId, username }: { userId: string; username: string }) {
  return { person: { username: normalizeUsername(username) }, userId };
}

/** Answers the same whether or not they followed anyone by that name, so it says nothing about one. */
export async function unfollowPerson(username: string): Promise<FollowPersonResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  await db.delete(tables.follows).where(matching.follows(followOf({ userId, username })));
  revalidateCacheTags([getFollowedPeopleCacheTag(userId)]);
  return { status: "ready" };
}

/** They opened the newest thing on this page, so it's no longer new to them. */
export async function markPersonNewsSeen(username: string): Promise<FollowPersonResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  await db
    .update(tables.follows)
    .set({ seenAt: new Date() })
    .where(matching.follows(followOf({ userId, username })));

  revalidateCacheTags([getFollowedPeopleCacheTag(userId)]);
  return { status: "ready" };
}
