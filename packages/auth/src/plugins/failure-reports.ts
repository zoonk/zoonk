import { httpStatus } from "@zoonk/utils/http-status";
import { reportFailure } from "@zoonk/utils/logger";
import { type BetterAuthPlugin } from "better-auth";
import { isAPIError } from "better-auth/api";
import { BETTER_AUTH_BASE_PATH } from "../config";

/**
 * Codes a social sign-in redirects with when our server or the provider failed, so the learner
 * couldn't sign in through no fault of theirs. A denied consent, a missing or expired state, a
 * provider account without an email and the like are the learner's, and stay quiet.
 */
const SERVER_REDIRECT_ERRORS = new Set([
  "invalid_code",
  "issuer_mismatch",
  "issuer_missing",
  "no_callback_url",
  "nonce_binding_missing",
  "oauth_provider_not_found",
  "server_error",
  "temporarily_unavailable",
  "unable_to_create_session",
  "unable_to_create_user",
  "unable_to_get_user_info",
  "unable_to_link_account",
  "unable_to_update_account",
]);

const OWN_CALLBACK = new RegExp(`^${BETTER_AUTH_BASE_PATH}/callback/[^/]+$`, "u");

/**
 * A provider that posts its callback, such as Apple, is first sent on to Better Auth's own GET
 * callback with the same `error`, before its state is checked. Only the redirect after that one
 * ends the sign-in.
 */
function readRedirectError(response: Response): string | null {
  const location = response.headers.get("location");

  if (!location) {
    return null;
  }

  const url = new URL(location, "http://localhost");
  return OWN_CALLBACK.test(url.pathname) ? null : url.searchParams.get("error");
}

/**
 * Better Auth's `onAPIError.onError`: a crash or a 5xx is reported under its error code. A refusal
 * it answers with a 4xx, such as a wrong or expired code, is the learner's and stays quiet.
 */
export function reportAuthApiError(error: unknown): void {
  if (!isAPIError(error)) {
    reportFailure("Auth request failed", { error });
    return;
  }

  if (error.statusCode >= httpStatus.internalError) {
    reportFailure("Auth request failed", { error, key: error.body?.code ?? String(error.status) });
  }
}

/**
 * Better Auth's router never passes a redirect to `onAPIError`, and a social sign-in turns a failed
 * code exchange or account lookup into one, so its response is read here instead.
 */
export function failureReportsPlugin() {
  return {
    id: "failure-reports",
    onResponse: async (response) => {
      const code = readRedirectError(response);

      if (code && SERVER_REDIRECT_ERRORS.has(code)) {
        reportFailure("Social sign-in failed", { key: code });
      }
    },
  } satisfies BetterAuthPlugin;
}
