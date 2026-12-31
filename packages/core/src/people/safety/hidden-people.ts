import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getFollowedPeopleCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { type PersonSummary } from "../public/contract";

/** Everyone the reader blocked and everyone who blocked them, who are nowhere for each other. */
export async function findHiddenIds(userId: string): Promise<ReadonlySet<string>> {
  const blocks = await db.query.blocks.findMany({
    columns: { blockedId: true, userId: true },
    where: { OR: [{ blockedId: userId }, { userId }] },
  });

  return new Set(blocks.map((block) => (block.userId === userId ? block.blockedId : block.userId)));
}

/** The usernames the reader never meets, for a page that everyone else shares. */
export async function getHiddenUsernames(): Promise<string[]> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return [];
  }

  cacheTag(getFollowedPeopleCacheTag(session.user.id));
  const hidden = await findHiddenIds(session.user.id);

  if (hidden.size === 0) {
    return [];
  }

  const people = await db.query.users.findMany({
    columns: { username: true },
    where: { id: { in: [...hidden] } },
  });

  return people.flatMap(({ username }) => username ?? []);
}

/** A list of people as this reader may see it. */
export async function withoutHidden<Person extends Pick<PersonSummary, "username">>(
  people: readonly Person[],
): Promise<Person[]> {
  const hidden = new Set(await getHiddenUsernames());
  return people.filter(({ username }) => !hidden.has(username));
}
