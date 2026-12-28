import "server-only";
import { mayAddPasskey } from "@zoonk/auth/passkeys/passkey-change";
import { asc, db, eq, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getPasskeysCacheTag } from "../cache/tags";
import { getSession } from "./get-session";

export type PasskeyView = { createdAt: Date | null; id: string; name: string | null };

/** The signed-in person's passkeys, oldest first. Null for a guest, who has no account to log in to. */
export async function getPasskeys(): Promise<PasskeyView[] | null> {
  "use cache: private";

  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  cacheTag(getPasskeysCacheTag(session.user.id));

  return db.query.passkeys.findMany({
    columns: { createdAt: true, id: true, name: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { userId: session.user.id },
  });
}

/**
 * Better Auth's passkey endpoints write from the browser, where no core write can expire the
 * list, so the page that called them asks for it to be read again.
 */
export async function expirePasskeys(): Promise<void> {
  const session = await getSession();

  if (session) {
    revalidateCacheTags([getPasskeysCacheTag(session.user.id)]);
  }
}

/**
 * Whether to offer the signed-in person their first passkey as they sign up: only while their login
 * is fresh enough to take one with nothing more to confirm.
 */
export async function mayOfferPasskey(): Promise<boolean> {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return false;
  }

  const userId = session.user.id;

  const [mayAdd, passkeys] = await Promise.all([
    mayAddPasskey({ sessionId: session.session.id, userId }),
    db.$count(tables.passkeys, eq(tables.passkeys.userId, userId)),
  ]);

  return mayAdd && passkeys === 0;
}
