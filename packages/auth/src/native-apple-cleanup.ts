import { db, eq, tables } from "@zoonk/db";
import { type NativeAppleAuthChanges } from "./native-apple-session";
import { type AppleAuthorization, revokeAppleToken } from "./providers/apple-rest";

export type VerifiedAppleAuthorization = {
  authorization: AppleAuthorization;
  clientIdentifier: string;
  issuer: string;
  subject: string;
};

/**
 * Better Auth publishes the user and its Apple account as it creates them, and another sign-in may
 * use them at once, so a failed attempt takes back only its own sessions; the account stays.
 */
export async function deleteAttemptSessions({ sessionToken }: NativeAppleAuthChanges) {
  if (sessionToken) {
    await db.delete(tables.sessions).where(eq(tables.sessions.token, sessionToken));
  }
}

export async function throwAfterCleanup({
  authorization,
  changes = {},
  clientIdentifier,
  error,
}: VerifiedAppleAuthorization & {
  changes?: NativeAppleAuthChanges;
  error: unknown;
}): Promise<never> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Every cleanup failure is thrown below with the original error.
  const cleanupResults = await Promise.allSettled([
    deleteAttemptSessions(changes),
    revokeAppleToken({
      clientIdentifier,
      token: authorization.refreshToken,
      tokenType: "refresh_token",
    }),
  ]);

  const cleanupErrors = cleanupResults
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => result.reason as unknown);

  if (cleanupErrors.length > 0) {
    throw new AggregateError(
      [error, ...cleanupErrors],
      "Native Apple session and authorization cleanup failed",
      { cause: error },
    );
  }

  throw error;
}
