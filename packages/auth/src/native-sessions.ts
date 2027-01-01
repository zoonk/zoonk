import { auth } from "@zoonk/auth";
import { db, eq, tables } from "@zoonk/db";
import { getString, isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { callNativeAuthHandler, sendNativeAuthRequest } from "./native-auth-handler";
import { readPasskeyAttemptToken, withPasskeyAttempt } from "./passkeys/passkey-attempt";
import { PASSKEY_REGISTRATION_ORIGIN } from "./passkeys/relying-party";

function getSessionToken(response: unknown) {
  const token = getString(response, "token");

  if (!token) {
    throw new Error("Native sign-in did not create a session");
  }

  return { token };
}

export async function createEmailSignInCode({
  email,
  headers,
  requestURL,
}: {
  email: string;
  headers: Headers;
  requestURL: string;
}) {
  await callNativeAuthHandler({
    body: { email, type: "sign-in" },
    handler: auth.handler,
    headers,
    path: "/email-otp/send-verification-otp",
    requestURL,
  });
}

export async function createEmailCodeSession({
  code,
  email,
  headers,
  requestURL,
}: {
  code: string;
  email: string;
  headers: Headers;
  requestURL: string;
}) {
  const response = await callNativeAuthHandler({
    body: { email, otp: code },
    handler: auth.handler,
    headers,
    path: "/sign-in/email-otp",
    requestURL,
  });

  return getSessionToken(response);
}

export async function createGuestSession({
  headers,
  requestURL,
}: {
  headers: Headers;
  requestURL: string;
}) {
  const response = await callNativeAuthHandler({
    body: {},
    handler: auth.handler,
    headers,
    path: "/sign-in/anonymous",
    requestURL,
  });

  return getSessionToken(response);
}

export async function createGoogleSession({
  headers,
  idToken,
  requestURL,
}: {
  headers: Headers;
  idToken: string;
  requestURL: string;
}) {
  const response = await callNativeAuthHandler({
    body: { idToken: { token: idToken }, provider: "google" },
    handler: auth.handler,
    headers,
    path: "/sign-in/social",
    requestURL,
  });

  return getSessionToken(response);
}

/** Starts a login with a passkey: what the device's prompt needs, and the token that names this try. */
export async function createPasskeySignInAttempt({
  headers,
  requestURL,
}: {
  headers: Headers;
  requestURL: string;
}) {
  const started = await sendNativeAuthRequest({
    handler: auth.handler,
    headers,
    path: "/passkey/generate-authenticate-options",
    requestURL,
  });

  return {
    attemptToken: readPasskeyAttemptToken(started.headers),
    requestJson: JSON.stringify(started.body),
  };
}

export async function createPasskeySession({
  attemptToken,
  headers,
  requestURL,
  responseJson,
}: {
  attemptToken: string;
  headers: Headers;
  requestURL: string;
  responseJson: string;
}) {
  const attempt = withPasskeyAttempt({ attemptToken, headers });

  // Better Auth takes a cookie only from a page it knows, and an app has none to name.
  if (!attempt.has("origin")) {
    attempt.set("origin", PASSKEY_REGISTRATION_ORIGIN);
  }

  const response = await callNativeAuthHandler({
    body: { response: parseJsonOrNull(responseJson) },
    handler: auth.handler,
    headers: attempt,
    path: "/passkey/verify-authentication",
    requestURL,
  });

  return getSessionToken(isJsonObject(response) ? response.session : null);
}

export async function createRestoreKey({
  headers,
  registrationResponseJson,
  requestURL,
}: {
  headers: Headers;
  registrationResponseJson: string;
  requestURL: string;
}) {
  await callNativeAuthHandler({
    body: { registrationResponseJson },
    handler: auth.handler,
    headers,
    path: "/restore-key/register",
    requestURL,
  });
}

export async function createRestoreKeySession({
  authenticationResponseJson,
  headers,
  requestURL,
}: {
  authenticationResponseJson: string;
  headers: Headers;
  requestURL: string;
}) {
  const response = await callNativeAuthHandler({
    body: { authenticationResponseJson },
    handler: auth.handler,
    headers,
    path: "/restore-key/session",
    requestURL,
  });

  return {
    ...getSessionToken(response),
    isGuest: isJsonObject(response) && response.isGuest === true,
  };
}

/**
 * Throws when the session can't be read or deleted: Better Auth's sign-out swallows persistence
 * failures, and native clients clear the Keychain only after this succeeds.
 */
export async function deleteCurrentSession({
  headers,
  requestURL,
}: {
  headers: Headers;
  requestURL: string;
}) {
  const current = await sendNativeAuthRequest({
    handler: auth.handler,
    headers,
    path: "/get-session",
    query: { disableCookieCache: "true" },
    requestURL,
  });

  const token = getString(isJsonObject(current.body) ? current.body.session : null, "token");

  if (token) {
    await db.delete(tables.sessions).where(eq(tables.sessions.token, token));
  }

  const signOut = await sendNativeAuthRequest({
    body: {},
    handler: auth.handler,
    headers,
    path: "/sign-out",
    requestURL,
  });

  return { headers: signOut.headers };
}
