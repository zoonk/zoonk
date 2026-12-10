import { httpStatus } from "@zoonk/utils/http-status";
import { z } from "zod";
import { type AppleConfiguration, getAppleClientSecret, getAppleConfiguration } from "./apple";

const APPLE_REVOKE_URL = "https://appleid.apple.com/auth/revoke";
const APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";
const APPLE_REQUEST_TIMEOUT_MS = 10_000;

const appleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  id_token: z.string().min(1),
  refresh_token: z.string().min(1),
});

const appleErrorResponseSchema = z.object({ error: z.string() });

export type AppleAuthorization = {
  accessToken: string;
  expiresIn: number;
  idToken: string;
  refreshToken: string;
};

export type AppleAuthorizationFailure = "configuration" | "invalidCredential" | "unavailable";

export class AppleAuthorizationError extends Error {
  readonly reason: AppleAuthorizationFailure;

  constructor(reason: AppleAuthorizationFailure) {
    super(`Apple authorization failed: ${reason}`);
    this.name = "AppleAuthorizationError";
    this.reason = reason;
  }
}

type AppleRequest = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

type AppleRESTDependencies = {
  configuration: AppleConfiguration | null;
  getClientSecret: typeof getAppleClientSecret;
  request: AppleRequest;
  requestTimeoutMs?: number;
};

const liveDependencies: AppleRESTDependencies = {
  configuration: getAppleConfiguration(),
  getClientSecret: getAppleClientSecret,
  request: fetch,
};

/** Check before exchanging: Apple's authorization code can be exchanged only once. */
function requireAppleConfiguration(configuration: AppleConfiguration | null) {
  if (!configuration) {
    throw new AppleAuthorizationError("configuration");
  }

  return configuration;
}

async function requestApple({
  body,
  dependencies,
  url,
}: {
  body: URLSearchParams;
  dependencies: AppleRESTDependencies;
  url: string;
}) {
  try {
    return await dependencies.request(url, {
      body: body.toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      method: "POST",
      signal: AbortSignal.timeout(dependencies.requestTimeoutMs ?? APPLE_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new AppleAuthorizationError("unavailable");
  }
}

/** Only `invalid_grant` (a reused or expired code) is the learner's to fix; other 4xx answers mean our Apple setup drifted. */
async function getAppleFailure(response: Response): Promise<AppleAuthorizationError> {
  if (response.status >= httpStatus.internalError) {
    return new AppleAuthorizationError("unavailable");
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A body that isn't JSON fails the schema next, which decides it.
  const payload = appleErrorResponseSchema.safeParse(await response.json().catch(() => null));

  return new AppleAuthorizationError(
    payload.success && payload.data.error === "invalid_grant"
      ? "invalidCredential"
      : "configuration",
  );
}

/** iOS codes use the bundle identifier and no redirect_uri; authorize-page codes use the Services ID and the redirect_uri they were issued for. */
export async function exchangeNativeAppleAuthorizationCode({
  authorizationCode,
  clientIdentifier,
  dependencies = liveDependencies,
  redirectURI,
}: {
  authorizationCode: string;
  clientIdentifier: string;
  dependencies?: AppleRESTDependencies;
  redirectURI?: string;
}): Promise<AppleAuthorization> {
  const configuration = requireAppleConfiguration(dependencies.configuration);
  const clientSecret = await dependencies.getClientSecret({ clientIdentifier, configuration });

  const body = new URLSearchParams({
    client_id: clientIdentifier,
    client_secret: clientSecret,
    code: authorizationCode,
    grant_type: "authorization_code",
    ...(redirectURI ? { redirect_uri: redirectURI } : {}),
  });

  const response = await requestApple({ body, dependencies, url: APPLE_TOKEN_URL });

  if (!response.ok) {
    throw await getAppleFailure(response);
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A body that isn't JSON fails the schema next, which decides it.
  const payload = appleTokenResponseSchema.safeParse(await response.json().catch(() => null));

  if (!payload.success) {
    throw new AppleAuthorizationError("unavailable");
  }

  return {
    accessToken: payload.data.access_token,
    expiresIn: payload.data.expires_in,
    idToken: payload.data.id_token,
    refreshToken: payload.data.refresh_token,
  };
}

/** Apple answers 200 for a token already revoked too, so deletion retries are safe. */
export async function revokeAppleToken({
  clientIdentifier,
  dependencies = liveDependencies,
  token,
  tokenType,
}: {
  clientIdentifier: string;
  dependencies?: AppleRESTDependencies;
  token: string;
  tokenType: "access_token" | "refresh_token";
}) {
  const configuration = requireAppleConfiguration(dependencies.configuration);
  const clientSecret = await dependencies.getClientSecret({ clientIdentifier, configuration });

  const body = new URLSearchParams({
    client_id: clientIdentifier,
    client_secret: clientSecret,
    token,
    token_type_hint: tokenType,
  });

  const response = await requestApple({ body, dependencies, url: APPLE_REVOKE_URL });

  if (!response.ok) {
    throw await getAppleFailure(response);
  }
}
