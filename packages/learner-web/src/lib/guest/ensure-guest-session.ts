import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { noteSignIn } from "../learner/learner-store";
import { carryUsageDataChoiceToAccount } from "../usage-data/usage-data-choice";
import { keepSessionToken, readBrowserSession } from "../workflow/auth-headers";

export type GuestSession =
  | { isGuest: boolean; learnerId: string; status: "ready" }
  | { status: "failed" };

const FAILED: GuestSession = { status: "failed" };

/**
 * Only a check that answered "no session" makes a guest: after a failed check, signing in anonymously
 * could replace a signed-in learner's session. The auth client loads on the first tap that needs it.
 */
async function startGuestSession(): Promise<GuestSession> {
  const { data, error: checkError } = await readBrowserSession();

  if (checkError) {
    logWarning("[ensureGuestSession] Could not check the session:", checkError);
    return FAILED;
  }

  if (data) {
    return { isGuest: data.user.isAnonymous === true, learnerId: data.user.id, status: "ready" };
  }

  const { authClient } = await import("@zoonk/auth/client/guest");
  const { data: guest, error } = await authClient.signIn.anonymous();

  if (error || !guest) {
    logWarning("[ensureGuestSession] Could not start a guest session:", error);
    return FAILED;
  }

  keepSessionToken(guest.token);

  // A visitor's choice goes with the guest before its first learning, so the server's events follow it.
  if (!(await carryUsageDataChoiceToAccount())) {
    return FAILED;
  }

  noteSignIn();
  return { isGuest: true, learnerId: guest.user.id, status: "ready" };
}

let pending: Promise<GuestSession> | null = null;

/** Two callers at once wait for the same sign-in instead of making two guests. */
export function ensureGuestSession(): Promise<GuestSession> {
  pending ??= safeAsync(startGuestSession)
    .then(({ data, error }) => {
      if (error) {
        reportFailure("Couldn't start a guest session", { error });
      }

      return data ?? FAILED;
    })
    .finally(() => {
      pending = null;
    });

  return pending;
}
