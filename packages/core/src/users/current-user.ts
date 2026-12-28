import "server-only";
import { auth } from "@zoonk/auth";
import { findAvailableUsername } from "@zoonk/auth/available-username";
import { type ProfileUpdate } from "@zoonk/auth/profile-update";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { db, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../cache/tags";
import { expirePage, owePageNotice, recordPageNotice } from "../people/publish/page-notice";
import { checkChangedWords } from "../people/safety/check-change";
import { toPageChange } from "../people/safety/waiting-changes";
import { getSession } from "./get-session";
import { NameRefusedError } from "./name-refused-error";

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

/**
 * The name and the username of someone with a public page are on it, so they pass the check its other
 * words do. `overtaken`: they chose others while these were being checked.
 */
async function checkPublicName({
  update,
  userId,
}: {
  update: ProfileUpdate;
  userId: string;
}): Promise<"overtaken" | "passed" | "private"> {
  const profile = await db.query.profiles.findFirst({
    columns: { userId: true },
    where: { publishedAt: { isNotNull: true }, userId },
  });

  if (!profile) {
    return "private";
  }

  const { status } = await checkChangedWords({
    change: toPageChange({ about: Object.keys(update), input: update, userId }),
    words: Object.entries(update).flatMap(([id, text]) => (text ? [{ id, text }] : [])),
  });

  if (status !== "passed" && status !== "overtaken") {
    throw new NameRefusedError();
  }

  return status;
}

/**
 * After the new name is saved. A page published while it was being saved shows a name nothing
 * checked, so it goes private again, and its owner's next Publish checks them together.
 */
async function settlePublicName({ isChecked, userId }: { isChecked: boolean; userId: string }) {
  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    if (!isChecked) {
      await tx
        .update(tables.profiles)
        .set({ publishedAt: null })
        .where(matching.profiles({ publishedAt: { isNotNull: true }, userId }));
    }

    await owePageNotice(tx, { userId });
  });
}

/** Requires sign-in; throws `NameRefusedError` for a name a public page can't have. Updates through Better Auth and returns the fresh account after cache invalidation. */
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

  const check = await checkPublicName({ update, userId: currentUser.id });

  if (check === "overtaken") {
    return findCurrentUser(currentUser.id);
  }

  const isPublic = check === "passed";

  if (isPublic) {
    await recordPageNotice(currentUser.id);
  }

  await auth.api.updateUser({ body: update, headers: await headers() });

  await settlePublicName({ isChecked: isPublic, userId: currentUser.id });

  const user = await findCurrentUser(session.user.id);

  if (!user) {
    return null;
  }

  revalidateCacheTags([getUserSessionCacheTag(user.id)]);
  await expirePage({ userId: user.id });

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
