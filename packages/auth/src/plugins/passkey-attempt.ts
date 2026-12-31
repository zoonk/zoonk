import { type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { readPasskeyAttemptToken, withPasskeyAttempt } from "../passkeys/passkey-attempt";
import {
  PASSKEY_ATTEMPT_HEADER,
  isPasskeyAttemptToken,
} from "../passkeys/passkey-attempt-contract";

const START_PATH = "/passkey/generate-authenticate-options";
const ANSWER_PATH = "/passkey/verify-authentication";

/** A login page waits for a passkey as long as it's open. */
const LOGIN_ATTEMPT_MS = 86_400_000;

const nameAttempt = createAuthMiddleware(async (context) => {
  const { responseHeaders } = context.context;

  if (responseHeaders?.has("set-cookie")) {
    context.setHeader(PASSKEY_ATTEMPT_HEADER, readPasskeyAttemptToken(responseHeaders));
  }
});

/**
 * Lets a login page keep its own challenge, in a header, until a passkey answers. With only Better
 * Auth's cookie, a second tab would replace the first one's, and a page left open for five minutes
 * would lose it.
 */
export function passkeyAttemptPlugin() {
  return {
    hooks: { after: [{ handler: nameAttempt, matcher: ({ path }) => path === START_PATH }] },
    id: "passkey-attempt",
    init: () => ({
      options: {
        databaseHooks: {
          verification: {
            create: {
              before: async (_, context) =>
                context?.path === START_PATH
                  ? { data: { expiresAt: new Date(Date.now() + LOGIN_ATTEMPT_MS) } }
                  : undefined,
            },
          },
        },
      },
    }),
    onRequest: async (request) => {
      const attemptToken = request.headers.get(PASSKEY_ATTEMPT_HEADER) ?? "";
      const { pathname } = new URL(request.url);

      if (
        pathname !== `${BETTER_AUTH_BASE_PATH}${ANSWER_PATH}` ||
        !isPasskeyAttemptToken(attemptToken)
      ) {
        return;
      }

      // Next.js hands over a stand-in for the request, which `Request` can't copy.
      return {
        request: new Request(request.url, {
          body: await request.text(),
          headers: withPasskeyAttempt({ attemptToken, headers: request.headers }),
          method: request.method,
        }),
      };
    },
  } satisfies BetterAuthPlugin;
}
