import "server-only";
import { auth } from "@zoonk/auth";
import { findAvailableUsername } from "@zoonk/auth/available-username";
import { type ProfileUpdate } from "@zoonk/auth/profile-update";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getPersonCacheTag, getPersonNameCacheTag, getUserSessionCacheTag } from "../cache/tags";
import { getSession } from "./get-session";

async function findCurrentUser(userId: string) {
  const user = await db.query.users.findFirst({
    columns: {
      analyticsDisabled: true,
      createdAt: true,
      email: true,
      emailVerified: true,
      id: true,
      image: true,
      name: true,
      updatedAt: true,
      username: true,
    },
    where: { id: userId },
  });

  return user ?? null;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof findCurrentUser>>>;

/** Returns the session's account; its private cache shares reads only within the render tree. */
export async function getCurrentUser() {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  cacheTag(getUserSessionCacheTag(session.user.id));
  return findCurrentUser(session.user.id);
}

/**
 * Better Auth must not rewrite an unchanged username, and a name saved before the length limit
 * stays while it's unchanged.
 */
function getSessionUserUpdate({
  currentUser,
  input,
}: {
  currentUser: CurrentUser;
  input: ProfileUpdate;
}): ProfileUpdate {
  const name = input.name?.trim();
  const username = input.username === undefined ? undefined : normalizeUsername(input.username);

  return {
    ...(name !== undefined && name !== currentUser.name.trim() && { name }),
    ...(username !== undefined && username !== currentUser.username && { username }),
  };
}

function hasSessionUserUpdate(input: ProfileUpdate): boolean {
  return Object.keys(input).length > 0;
}

/** Requires sign-in; updates through Better Auth and returns the fresh account after cache invalidation. */
export async function updateCurrentUser({ input }: { input: ProfileUpdate }) {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const currentUser = await findCurrentUser(session.user.id);

  if (!currentUser) {
    return null;
  }

  const update = getSessionUserUpdate({ currentUser, input });

  if (!hasSessionUserUpdate(update)) {
    return currentUser;
  }

  await auth.api.updateUser({ body: update, headers: await headers() });

  const user = await findCurrentUser(session.user.id);

  if (!user) {
    return null;
  }

  revalidateCacheTags([
    getUserSessionCacheTag(user.id),
    getPersonCacheTag(user.id),
    ...(user.username ? [getPersonNameCacheTag(user.username)] : []),
  ]);

  return user;
}

/** Uses Better Auth's username rules; availability is advisory because the later update is authoritative. */
export async function getUsernameAvailability(username: string) {
  const normalizedUsername = normalizeUsername(username);

  const result = await auth.api.isUsernameAvailable({
    body: { username: normalizedUsername },
    headers: await headers(),
  });

  return { isAvailable: result.available, username: normalizedUsername };
}

/** Returns null without a session or when all email-derived names are taken. */
export async function suggestCurrentUsername(): Promise<string | null> {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const currentUser = await findCurrentUser(session.user.id);

  if (!currentUser) {
    return null;
  }

  return currentUser.username ?? findAvailableUsername(currentUser.email);
}
