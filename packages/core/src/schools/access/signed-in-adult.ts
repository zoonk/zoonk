import "server-only";
import { getSession } from "../../users/get-session";
import { getSchoolCaller } from "./who";

/** Whoever is signed in with an account, for what they do before being in a school. Null for a child or a family. */
export async function getSignedInAdult() {
  const [session, caller] = await Promise.all([getSession(), getSchoolCaller()]);
  return session && caller?.kind === "adult" ? { user: session.user, userId: caller.userId } : null;
}

/** Who is signed in as other people are told of them: the name they typed, which may be empty, and their address. */
export async function readAccount(): Promise<{ email: string; name: string }> {
  const session = await getSession();
  return { email: session?.user.email ?? "", name: session?.user.name.trim() ?? "" };
}
