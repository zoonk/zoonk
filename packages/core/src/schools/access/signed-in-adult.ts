import "server-only";
import { getSession } from "../../users/get-session";
import { getSchoolCaller } from "./who";

/** Whoever is signed in with an account, for what they do before being in a school. Null for a child or a family. */
export async function getSignedInAdult() {
  const [session, caller] = await Promise.all([getSession(), getSchoolCaller()]);
  return session && caller?.kind === "adult" ? { user: session.user, userId: caller.userId } : null;
}
