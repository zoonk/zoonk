import { createHash, createHmac, randomBytes } from "node:crypto";
import { type TransactionClient, and, likePattern, not, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { isAPIError } from "better-auth/api";
import { symmetricEncrypt } from "better-auth/crypto";
import { getAuthSecret } from "./auth-secret";
import { SESSION_EXPIRES_IN_DAYS } from "./config";

export const SITE_SESSION_SECONDS = 60 * 60 * 24 * SESSION_EXPIRES_IN_DAYS;
const STATE_BYTES = 32;
export const SITE_SCOPE = "site:learn";
const SITE_CLIENT_PREFIX = "site-";

export type SiteClient = {
  domainId: string;
  hostname: string;
  organizationId: string;
  subscriptionId: string;
  verifiedAt: Date;
};

function digest(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}

function secret() {
  const key = getAuthSecret();

  if (!key) {
    throw new Error("Missing auth secret");
  }

  return key;
}

/** A new proof or subscription never inherits the earlier owner's logins. */
function credentials(site: SiteClient) {
  const redirect = `https://${site.hostname}/auth/callback`;

  const id = digest(
    JSON.stringify([
      site.organizationId,
      site.domainId,
      site.subscriptionId,
      site.verifiedAt,
      redirect,
    ]),
  );

  const clientId = `${SITE_CLIENT_PREFIX}${id}`;
  const clientSecret = createHmac("sha256", secret()).update(clientId).digest("base64url");
  return { clientId, clientSecret, redirect };
}

export function siteLoginState() {
  const verifier = randomBytes(STATE_BYTES).toString("base64url");

  return {
    challenge: digest(verifier),
    state: randomBytes(STATE_BYTES).toString("base64url"),
    verifier,
  };
}

export async function authorizeSite({
  challenge,
  headers,
  site,
  state,
}: {
  challenge: string;
  headers: Headers;
  site: SiteClient;
  state: string;
}) {
  const { auth } = await import("@zoonk/auth");
  const { clientId, clientSecret, redirect } = credentials(site);

  await prisma.orm.public.OauthClient.upsert({
    conflictOn: ["clientId"],
    create: {
      applicationType: "web",
      clientId,
      clientSecret: await symmetricEncrypt({ data: clientSecret, key: secret() }),
      grantTypes: ["authorization_code"],
      name: site.hostname,
      redirectUris: [redirect],
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [SITE_SCOPE],
      skipConsent: true,
      tokenEndpointAuthMethod: "client_secret_post",
    },
    update: {},
  });

  const request = new Headers(headers);
  request.set("accept", "application/json");

  const result = await auth.api.oauth2Authorize({
    body: {
      client_id: clientId,
      code_challenge: challenge,
      code_challenge_method: "S256",
      prompt: "none",
      redirect_uri: redirect,
      response_type: "code",
      scope: SITE_SCOPE,
      state,
    },
    headers: request,
    method: "POST",
  });

  const location = getString(result, "url");

  if (!location) {
    return null;
  }

  const url = new URL(location);

  return url.origin + url.pathname === redirect && url.searchParams.get("state") === state
    ? url.searchParams.get("code")
    : null;
}

export async function redeemSiteCode({
  code,
  site,
  verifier,
}: {
  code: string;
  site: SiteClient;
  verifier: string;
}) {
  const { auth } = await import("@zoonk/auth");
  const { clientId, clientSecret, redirect } = credentials(site);

  const { data, error } = await safeAsync(() =>
    auth.api.oauth2Token({
      body: {
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirect,
      },
    }),
  );

  if (error && !isAPIError(error)) {
    throw error;
  }

  return getString(data, "access_token");
}

export async function readSiteToken({ site, token }: { site: SiteClient; token: string }) {
  const { clientId } = credentials(site);
  const now = new Date();

  const access = await prisma.orm.public.OauthAccessToken.where({
    clientId,
    confirmation: null,
    revoked: null,
    token: digest(token),
  })
    .where((row) =>
      and(
        row.client.some({ disabled: false }),
        row.expiresAt.gt(now),
        row.scopes.eq([SITE_SCOPE]),
        row.session.some((session) => session.expiresAt.gt(now)),
        row.user.some((user) => not(user.banned.eq(true))),
      ),
    )
    .select("createdAt", "expiresAt", "id", "sessionId", "userId")
    .include("user", (user) => user.select("email", "id", "isAnonymous", "name"))
    .first();

  if (!access?.user || !access.sessionId) {
    return null;
  }

  return {
    session: { createdAt: access.createdAt, expiresAt: access.expiresAt, id: access.sessionId },
    user: access.user,
  };
}

export async function revokeSiteToken({ site, token }: { site: SiteClient; token: string }) {
  await prisma.orm.public.OauthAccessToken.where({
    clientId: credentials(site).clientId,
    token: digest(token),
  }).deleteAndCount();
}

/** Logs one person out of a company's own address, on every device. */
export async function endSiteLogins(
  tx: TransactionClient,
  { hostname, userId }: { hostname: string; userId: string },
): Promise<void> {
  await tx.orm.public.OauthAccessToken.where((row) =>
    and(
      row.client.some((client) =>
        and(
          client.clientId.like(likePattern.startsWith(SITE_CLIENT_PREFIX)),
          client.name.eq(hostname),
        ),
      ),
      row.userId.eq(userId),
    ),
  ).deleteAndCount();
}

/** A custom host never gets even an anonymous Better Auth credential. */
export async function startSiteGuest({ headers, site }: { headers: Headers; site: SiteClient }) {
  const { createGuestSession } = await import("./native-sessions");
  const { API_URL } = await import("@zoonk/utils/url");
  const clientHeaders = new Headers();

  for (const name of ["user-agent", "x-forwarded-for", "x-real-ip"]) {
    const value = headers.get(name);

    if (value) {
      clientHeaders.set(name, value);
    }
  }

  const guest = await createGuestSession({ headers: clientHeaders, requestURL: API_URL });
  const { challenge, state, verifier } = siteLoginState();

  const code = await authorizeSite({
    challenge,
    headers: new Headers({ authorization: `Bearer ${guest.token}` }),
    site,
    state,
  });

  return code ? redeemSiteCode({ code, site, verifier }) : null;
}
