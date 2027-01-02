import { findAvailableUsername } from "./available-username";
import { type UserCreateBeforeHook } from "./user-create-hooks";

const NAMED_SIGN_UPS = new Set<string | undefined>(["/callback/:id", "/sign-in/email-otp"]);

/**
 * An account that comes with a name gets a username from its email: one from Google or Apple in a
 * browser, and one whose name the school that invited them wrote. Any other email sign-up and the native
 * apps ask for the name in their own setup screens.
 */
export const nameNewAccount: UserCreateBeforeHook = async (user, context) => {
  if (!NAMED_SIGN_UPS.has(context?.path) || !user.name.trim()) {
    return { data: user };
  }

  const username = await findAvailableUsername(user.email);

  return { data: username ? { ...user, username } : user };
};
