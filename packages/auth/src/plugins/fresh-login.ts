import { type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { FRESH_LOGIN_MS, rememberFreshLogin } from "../passkeys/passkey-change";

const EMAIL_CODE_PATH = "/sign-in/email-otp";

/** Google and Apple, in a browser and in our apps. */
const PROVIDER_PATHS = new Set(["/callback/:id", "/sign-in/social"]);

/**
 * Google and Apple may log someone in with one press and nobody's face or code, so theirs counts
 * only as the account is made, when it has nothing yet to protect.
 */
const rememberLogin = createAuthMiddleware(async (context) => {
  const { newSession } = context.context;

  if (!newSession) {
    return;
  }

  const { session, user } = newSession;
  const isNewAccount = Date.now() - new Date(user.createdAt).getTime() < FRESH_LOGIN_MS;

  if (context.path === EMAIL_CODE_PATH || isNewAccount) {
    await rememberFreshLogin({ sessionId: session.id, userId: user.id });
  }
});

/** Remembers a login that just proved who it is, which lets that session change a passkey. */
export function freshLoginPlugin() {
  return {
    hooks: {
      after: [
        {
          handler: rememberLogin,
          matcher: ({ path }) =>
            path === EMAIL_CODE_PATH || (path !== undefined && PROVIDER_PATHS.has(path)),
        },
      ],
    },
    id: "fresh-login",
  } satisfies BetterAuthPlugin;
}
