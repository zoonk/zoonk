import "server-only";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getSession } from "@zoonk/core/users/get-session";

/** An adult's Zoonk account. Null for a guest too: a school's people are always named. */
export async function getAccount() {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const { email, image, name } = session.user;
  return { email, image, name };
}

/** Whoever is signed in. A child, or a family on its phone, has a name here and no account. */
export async function getSignedInPerson() {
  const account = await getAccount();

  if (account) {
    return { ...account, buddy: null, kind: "adult" as const, personId: null };
  }

  const mine = await getMyName();
  const kind = mine?.isStudent ? ("student" as const) : ("family" as const);

  return (
    mine && {
      buddy: mine.buddy,
      email: null,
      image: null,
      kind,
      name: mine.name,
      personId: mine.personId,
    }
  );
}
