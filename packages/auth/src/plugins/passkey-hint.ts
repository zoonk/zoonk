import { db, eq, tables } from "@zoonk/db";
import { type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { LOGIN_HINT_SECONDS, PASSKEY_HINT_COOKIE } from "../login-hints";
import { PASSKEY_COOKIE_DOMAIN } from "../passkeys/relying-party";

const DELETE_PATH = "/passkey/delete-passkey";

const PASSKEY_PATHS = new Set([
  DELETE_PATH,
  "/passkey/verify-authentication",
  "/passkey/verify-registration",
]);

const writePasskeyHint = createAuthMiddleware(async (context) => {
  if (isAPIError(context.context.returned)) {
    return;
  }

  const session = context.path === DELETE_PATH ? await getSessionFromCtx(context) : null;

  const isLastGone =
    session !== null &&
    (await db.$count(tables.passkeys, eq(tables.passkeys.userId, session.user.id))) === 0;

  context.setCookie(PASSKEY_HINT_COOKIE, isLastGone ? "" : "1", {
    domain: PASSKEY_COOKIE_DOMAIN,
    maxAge: isLastGone ? 0 : LOGIN_HINT_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: context.context.authCookies.sessionToken.attributes.secure,
  });
});

/** Tells the login page this browser has a passkey, so only someone with one is offered it. */
export function passkeyHintPlugin() {
  return {
    hooks: {
      after: [
        {
          handler: writePasskeyHint,
          matcher: (context) => context.path !== undefined && PASSKEY_PATHS.has(context.path),
        },
      ],
    },
    id: "passkey-hint",
  } satisfies BetterAuthPlugin;
}
