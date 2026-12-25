import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { getSession } from "./get-session";

/** Requires sign-in; provider linkage is omitted from bearer sessions, so native deletion reads it separately. */
export async function getCurrentUserHasAppleAccount() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const appleAccountCount = await db.$count(
    tables.accounts,
    matching.accounts({ providerId: "apple", userId: session.user.id }),
  );

  return appleAccountCount > 0;
}
