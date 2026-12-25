import { db, eq, foundRow, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { reportAuthEvent } from "./auth-events";
import {
  type VerifiedAppleAuthorization,
  deleteAttemptSessions,
  throwAfterAppleRevocation,
  throwAfterSessionCleanup,
} from "./native-apple-cleanup";
import { getAppleClient } from "./native-apple-client";
import { type NativeAppleCredentials } from "./native-apple-contract";
import { type NativeAppleSession, isNativeAppleSession } from "./native-apple-response";
import {
  type NativeAppleAuthAttempt,
  type NativeAppleAuthChanges,
  type NativeAppleSessionRequest,
  enforceNativeAppleSignInRateLimit,
  linkNativeAppleGuest,
  signInWithExistingAppleAccount,
  signInWithNativeAppleAccount,
} from "./native-apple-session";
import { exchangeNativeAppleAuthorizationCode, revokeAppleToken } from "./providers/apple-rest";
import { verifyNativeAppleIdentityToken } from "./providers/apple-token";

export { AppleAuthorizationError } from "./providers/apple-rest";
export type { NativeAppleCredentials } from "./native-apple-contract";

export class NativeAppleAccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NativeAppleAccountError";
  }
}

type AppleSessionCreator = (credentials: NativeAppleCredentials) => Promise<NativeAppleAuthAttempt>;

async function getExactAppleAccount({ subject }: { subject: string }) {
  return db.query.accounts
    .findFirst({ where: { accountId: subject, providerId: "apple" } })
    .then((row) => row ?? null);
}

async function exchangeVerifiedAuthorization(
  credentials: NativeAppleCredentials,
): Promise<VerifiedAppleAuthorization> {
  const { clientIdentifier, redirectURI } = getAppleClient(credentials.client);

  const originalIdentity = await verifyNativeAppleIdentityToken({
    clientIdentifier,
    nonce: credentials.nonce,
    token: credentials.idToken,
  });

  const authorization = await exchangeNativeAppleAuthorizationCode({
    authorizationCode: credentials.authorizationCode,
    clientIdentifier,
    redirectURI,
  });

  try {
    const exchangedIdentity = await verifyNativeAppleIdentityToken({
      clientIdentifier,
      token: authorization.idToken,
    });

    if (
      originalIdentity.issuer !== exchangedIdentity.issuer ||
      originalIdentity.subject !== exchangedIdentity.subject
    ) {
      throw new NativeAppleAccountError("Apple authorization identities do not match");
    }

    return { ...originalIdentity, authorization, clientIdentifier };
    // oxlint-disable-next-line zoonk/no-silent-catch -- throwAfterAppleRevocation rethrows once Apple's token is revoked.
  } catch (error) {
    return throwAfterAppleRevocation({
      authorization,
      clientIdentifier,
      error,
      issuer: originalIdentity.issuer,
      subject: originalIdentity.subject,
    });
  }
}

/** Requires the exact Apple account row first, so email-based linking can't store one person's grant on another's account. */
async function createVerifiedSession({
  credentials,
  createSession,
  verifiedAuthorization,
}: {
  credentials: NativeAppleCredentials;
  createSession: AppleSessionCreator;
  verifiedAuthorization: VerifiedAppleAuthorization;
}) {
  const attempt = await createSession(credentials);

  if (!attempt.success) {
    return throwAfterSessionCleanup({
      ...verifiedAuthorization,
      changes: attempt.changes,
      error: attempt.error,
    });
  }

  const { changes, response } = attempt;

  if (!isNativeAppleSession(response)) {
    return throwAfterSessionCleanup({
      ...verifiedAuthorization,
      changes,
      error: new Error("Native Apple sign-in did not create a session"),
    });
  }

  const account = await getExactAppleAccount(verifiedAuthorization).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- throwAfterSessionCleanup rethrows once the attempt's session is gone.
    (error: unknown) =>
      throwAfterSessionCleanup({
        ...verifiedAuthorization,
        changes,
        error,
        responseSessionToken: response.token,
      }),
  );

  if (!account || account.userId !== response.user.id) {
    return throwAfterSessionCleanup({
      ...verifiedAuthorization,
      changes,
      error: new NativeAppleAccountError("Apple account does not belong to the authenticated user"),
      responseSessionToken: response.token,
    });
  }

  return { account, changes, session: response };
}

/** The deletion instance also disables signup, in case this link changes after the check. */
async function requireExpectedAppleAccount({
  expectedUserId,
  verifiedAuthorization,
}: {
  expectedUserId: string;
  verifiedAuthorization: VerifiedAppleAuthorization;
}) {
  const account = await getExactAppleAccount(verifiedAuthorization).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- throwAfterAppleRevocation rethrows once Apple's token is revoked.
    (error: unknown) => throwAfterAppleRevocation({ ...verifiedAuthorization, error }),
  );

  if (!account || account.userId !== expectedUserId) {
    return throwAfterAppleRevocation({
      ...verifiedAuthorization,
      error: new NativeAppleAccountError("Apple reauthorization does not match the current user"),
    });
  }
}

async function persistAppleAuthorization({
  accountId,
  changes,
  session,
  verifiedAuthorization,
}: {
  accountId: string;
  changes: NativeAppleAuthChanges;
  session: NativeAppleSession;
  verifiedAuthorization: VerifiedAppleAuthorization;
}) {
  try {
    foundRow(
      await db
        .update(tables.accounts)
        .set({
          accessToken: verifiedAuthorization.authorization.accessToken,
          accessTokenExpiresAt: new Date(
            Date.now() + verifiedAuthorization.authorization.expiresIn * 1000,
          ),
          idToken: verifiedAuthorization.authorization.idToken,
          refreshToken: verifiedAuthorization.authorization.refreshToken,
        })
        .where(eq(tables.accounts.id, accountId))
        .returning({ id: tables.accounts.id }),
    );
    // oxlint-disable-next-line zoonk/no-silent-catch -- throwAfterSessionCleanup rethrows once the attempt's session is gone.
  } catch (error) {
    return throwAfterSessionCleanup({
      ...verifiedAuthorization,
      changes,
      error,
      responseSessionToken: session.token,
    });
  }
}

/** Stores Apple's refresh token in plaintext, as Better Auth stores every OAuth account's. */
export async function signInWithNativeApple(request: NativeAppleSessionRequest) {
  const { credentials, headers, requestURL } = request;

  await enforceNativeAppleSignInRateLimit({ headers, requestURL });

  const verifiedAuthorization = await exchangeVerifiedAuthorization(credentials);

  const { account, changes, session } = await createVerifiedSession({
    createSession: (nativeCredentials) =>
      signInWithNativeAppleAccount({ credentials: nativeCredentials, headers }),
    credentials,
    verifiedAuthorization,
  });

  await persistAppleAuthorization({
    accountId: account.id,
    changes,
    session,
    verifiedAuthorization,
  });

  // The grant is already saved on the account, so nothing is revoked; the guest keeps its progress.
  await linkNativeAppleGuest({
    headers,
    sessionToken: session.token,
    userId: session.user.id,
  }).catch(async (error: unknown) => {
    await deleteAttemptSessions({ changes, responseSessionToken: session.token });
    throw error;
  });

  await reportAuthEvent({ method: "apple", name: "sign-in", userId: session.user.id });

  return session;
}

/** Revokes the new Apple refresh token right away; the session only satisfies Better Auth's freshness check. */
export async function reauthorizeAppleForAccountDeletion({
  credentials,
  expectedUserId,
}: {
  credentials: NativeAppleCredentials;
  expectedUserId: string;
}) {
  const verifiedAuthorization = await exchangeVerifiedAuthorization(credentials);
  await requireExpectedAppleAccount({ expectedUserId, verifiedAuthorization });

  const { changes, session } = await createVerifiedSession({
    createSession: signInWithExistingAppleAccount,
    credentials,
    verifiedAuthorization,
  });

  if (session.user.id !== expectedUserId) {
    return throwAfterSessionCleanup({
      ...verifiedAuthorization,
      changes,
      error: new NativeAppleAccountError("Apple reauthorization does not match the current user"),
      responseSessionToken: session.token,
    });
  }

  try {
    await revokeAppleToken({
      clientIdentifier: verifiedAuthorization.clientIdentifier,
      token: verifiedAuthorization.authorization.refreshToken,
      tokenType: "refresh_token",
    });

    return { appleAuthorizationRevoked: true, sessionToken: session.token } as const;
  } catch (error) {
    reportFailure("Revoking a deleted account's Apple sign-in failed", { error });
    return { appleAuthorizationRevoked: false, sessionToken: session.token } as const;
  }
}
