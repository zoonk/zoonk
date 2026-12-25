import "server-only";
import { getSession } from "../../users/get-session";

/** The Zoonk account signed in here, by the name it goes by. Null for a guest, a child and a family. */
export async function getMyAccount(): Promise<{ email: string; id: string; name: string } | null> {
  const session = await getSession();

  return session && !session.user.isAnonymous
    ? {
        email: session.user.email,
        id: session.user.id,
        name: session.user.name || session.user.email,
      }
    : null;
}
