import "server-only";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getSession } from "@zoonk/core/users/get-session";

/** The Zoonk account this browser says is here. Null for a guest too: a school's people are always named. */
export async function getAccount() {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const { email, image, name } = session.user;
  return { email, image, name };
}

/**
 * Whoever is signed in. A child, or a family on its phone, has a name here and no account. A browser goes on saying
 * for an hour that an adult is here after they logged out everywhere, and the school then knows nobody.
 */
export async function getSignedInPerson() {
  const [account, schools] = await Promise.all([getAccount(), getMySchools()]);

  if (!schools) {
    return null;
  }

  if (account) {
    return { ...account, age: null, buddy: null, kind: "adult" as const, personId: null };
  }

  const mine = await getMyName();
  const kind = mine?.isStudent ? ("student" as const) : ("family" as const);

  return (
    mine && {
      age: mine.age,
      buddy: mine.buddy,
      email: null,
      image: null,
      kind,
      name: mine.name,
      personId: mine.personId,
    }
  );
}
