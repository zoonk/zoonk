import "server-only";
import { normalizeEmailAddress } from "@zoonk/utils/string";

type SessionUser = {
  email: string;
  emailVerified: boolean;
  id: string;
  isAnonymous?: boolean | null;
};

/** Only an account's own verified address is read or turned on: a guest's is made up, and an unverified one may be someone else's. */
export function getNewsletterAccount(user: SessionUser): { email: string; userId: string } | null {
  if (user.isAnonymous || !user.emailVerified) {
    return null;
  }

  return { email: normalizeEmailAddress(user.email), userId: user.id };
}
