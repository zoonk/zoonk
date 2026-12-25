import { db, matching, tables } from "@zoonk/db";
import { type NativeAppleAuthChanges } from "./native-apple-session";
import { type AppleAuthorization, revokeAppleToken } from "./providers/apple-rest";

export type VerifiedAppleAuthorization = {
  authorization: AppleAuthorization;
  clientIdentifier: string;
  issuer: string;
  subject: string;
};

export async function throwAfterAppleRevocation({
  authorization,
  clientIdentifier,
  error,
}: VerifiedAppleAuthorization & { error: unknown }): Promise<never> {
  try {
    await revokeAppleToken({
      clientIdentifier,
      token: authorization.refreshToken,
      tokenType: "refresh_token",
    });
  } catch (revocationError) {
    throw new AggregateError(
      [error, revocationError],
      "Apple authorization cleanup failed after native sign-in",
      { cause: revocationError },
    );
  }

  throw error;
}

/**
 * Better Auth publishes the user and its Apple account as it creates them, and another sign-in may
 * use them at once, so a failed attempt takes back only its own sessions; the account stays.
 */
export async function deleteAttemptSessions({
  changes,
  responseSessionToken,
}: {
  changes: NativeAppleAuthChanges;
  responseSessionToken?: string;
}) {
  const sessionTokens = [
    ...new Set(
      [changes.sessionToken, responseSessionToken].filter((token): token is string =>
        Boolean(token),
      ),
    ),
  ];

  if (sessionTokens.length > 0) {
    await db
      .delete(tables.sessions)
      .where(matching.sessions({ token: { in: [...sessionTokens] } }));
  }
}

export async function throwAfterSessionCleanup({
  authorization,
  changes,
  clientIdentifier,
  error,
  responseSessionToken,
}: VerifiedAppleAuthorization & {
  changes: NativeAppleAuthChanges;
  error: unknown;
  responseSessionToken?: string;
}): Promise<never> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Every cleanup failure is thrown below with the original error.
  const cleanupResults = await Promise.allSettled([
    deleteAttemptSessions({ changes, responseSessionToken }),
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
