import "server-only";
import { getSession } from "@zoonk/core/users/get-session";

/** Null for a guest too: a school's people are always named. */
export async function getSignedInPerson() {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const { email, image, name } = session.user;
  return { email, image, name };
}
