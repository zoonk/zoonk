import "server-only";
import { getSession } from "../../../users/get-session";
import { type OwnPageRefusal } from "../write-result";

/** Whose page it is: the session's, once it has an account. */
export async function readPageOwner(): Promise<
  OwnPageRefusal | { status: "ready"; userId: string }
> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  return session.user.isAnonymous
    ? { status: "accountNeeded" }
    : { status: "ready", userId: session.user.id };
}
