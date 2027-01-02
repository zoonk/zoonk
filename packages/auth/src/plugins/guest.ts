import { type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { parseSetCookieHeader, setSessionCookie } from "better-auth/cookies";
import { anonymous } from "better-auth/plugins";
import { linkGuestAccount } from "../guests/link-guest-account";

export function guestPlugin() {
  return anonymous({
    onLinkAccount: async ({ anonymousUser, newUser }) => {
      await linkGuestAccount({
        account: newUser.user,
        guestSessionId: anonymousUser.session.id,
        guestUserId: anonymousUser.user.id,
        sessionId: newUser.session.id,
      });
    },
  });
}

/**
 * Looking for a guest to link, the plugin above reads the session this browser held before the sign-in. When that
 * one is over, such as after another app logged out, the read also erases the cookie the sign-in just wrote:
 * the code was right, and the person had to log in again. Gone once https://github.com/better-auth/better-auth/issues/13694
 * is fixed in a release.
 */
const writeErasedSession = createAuthMiddleware(async (ctx) => {
  const { authCookies, newSession, responseHeaders } = ctx.context;
  const cookies = parseSetCookieHeader(responseHeaders?.get("set-cookie") ?? "");

  if (newSession && !cookies.get(authCookies.sessionToken.name)?.value) {
    await setSessionCookie(ctx, newSession);
  }
});

/** Right after the guest's, on the same sign-ins: a session that a request ends stays ended. */
export function keepNewSessionPlugin() {
  return {
    hooks: {
      after: guestPlugin().hooks.after.map((hook) => ({
        handler: writeErasedSession,
        matcher: (context: Parameters<typeof hook.matcher>[0]) => hook.matcher(context),
      })),
    },
    id: "keep-new-session",
  } satisfies BetterAuthPlugin;
}
