import "server-only";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { asc, db, matching, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getFollowedPeopleCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { loadPublicPage } from "../public/_utils/public-page";
import { type PersonSummary } from "../public/contract";

export type BlockPersonResult = { status: "notFound" | "ready" | "unauthorized" };

function expireBoth(one: string, other: string): void {
  revalidateCacheTags([getFollowedPeopleCacheTag(one), getFollowedPeopleCacheTag(other)]);
}

/** Neither sees the other anywhere from here on, and follows between them end. Nobody is told. */
export async function blockPerson(username: string): Promise<BlockPersonResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const page = await loadPublicPage(username);

  if (!page || page.userId === userId) {
    return { status: "notFound" };
  }

  const blockedId = page.userId;

  await db.transaction(async (tx) => {
    await tx.insert(tables.blocks).values({ blockedId, userId }).onConflictDoNothing();

    await tx.delete(tables.follows).where(
      matching.follows({
        OR: [
          { personId: blockedId, userId },
          { personId: userId, userId: blockedId },
        ],
      }),
    );
  });

  expireBoth(userId, blockedId);
  return { status: "ready" };
}

/** Answers the same whether or not they had blocked anyone by that name. */
export async function unblockPerson(username: string): Promise<BlockPersonResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const removed = await db
    .delete(tables.blocks)
    .where(matching.blocks({ blocked: { username: normalizeUsername(username) }, userId }))
    .returning({ blockedId: tables.blocks.blockedId });

  removed.forEach(({ blockedId }) => expireBoth(userId, blockedId));
  return { status: "ready" };
}

export type BlockedPerson = Pick<PersonSummary, "name" | "username">;

/** Whom the person blocked, the only place either is still named to them. */
export async function listBlockedPeople(): Promise<
  { people: BlockedPerson[]; status: "ready" } | { status: "unauthorized" }
> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  cacheTag(getFollowedPeopleCacheTag(userId));

  const people = await db.query.users.findMany({
    columns: { name: true, username: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { blockedBy: { userId } },
  });

  return {
    people: people.flatMap(({ name, username }) => (username ? [{ name, username }] : [])),
    status: "ready",
  };
}
