import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import {
  getOAuthProviderApi,
  oauthDeviceAuthorization,
  oauthProvider,
} from "@better-auth/oauth-provider";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { API_URL, MAIN_URL } from "@zoonk/utils/url";
import { type BetterAuthPlugin, type GenericEndpointContext } from "better-auth";
import { APIError, createAuthEndpoint, isAPIError } from "better-auth/api";
import { z } from "zod";
import {
  BRANDS_CLI_CLIENT_ID,
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
  CONNECT_PATH,
  MCP_URL,
  isBrandScope,
} from "../brand-access-contract";
import {
  CLI_CLIENT_ID,
  CLI_LOGIN_APPROVAL_PATH,
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "../cli-login-contract";
import { needsCompany, readChosenCompany } from "../connect-company";
import { SITE_SCOPE, SITE_SESSION_SECONDS } from "../site-login";

/**
 * Within this window a rotated refresh token gets the same new pair again, so a CLI that lost the
 * answer recovers the pair on its retry or its next command. Past it, the token counts as stolen,
 * so every token response tells the CLI how long it lasts.
 */
const REFRESH_TOKEN_REUSE_SECONDS = 120;

const APPROVAL_URL = new URL(CLI_LOGIN_APPROVAL_PATH, MAIN_URL).toString();
const CONNECT_URL = new URL(CONNECT_PATH, API_URL).toString();
const SHORT_LIFE = "1h";

/**
 * How long an access token with each scope lasts. The provider's own default is as long as a site
 * login, so a scope exists only with its life named here.
 */
const SCOPE_LIVES = {
  [BRAND_PROPOSE_SCOPE]: SHORT_LIFE,
  [BRAND_READ_SCOPE]: SHORT_LIFE,
  [SITE_SCOPE]: `${SITE_SESSION_SECONDS}s`,
  [STAFF_PROPOSE_SCOPE]: SHORT_LIFE,
  [STAFF_READ_SCOPE]: SHORT_LIFE,
  [STAFF_REPAIR_SCOPE]: SHORT_LIFE,
  offline_access: SHORT_LIFE,
};

/** All a tool from outside can ever ask for. Unset, the provider would offer it staff's scopes too. */
const TOOL_SCOPES = [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE, "offline_access"];

/** Where our client for Muse Code answers, as its migration registers it. */
const MUSE_CALLBACK = "http://127.0.0.1/oauth/callback";
const MUSE_CALLBACK_OF_ONE_LOGIN = /^http:\/\/127\.0\.0\.1:\d+\/oauth\/callback\/[\w-]+$/u;

/**
 * Muse Code ends its callback's path with a new word for every login, which no registered address
 * can match. It still never leaves the person's own computer.
 */
function isMuseLogin(redirectUri: string, registered: readonly string[]): boolean {
  return registered.includes(MUSE_CALLBACK) && MUSE_CALLBACK_OF_ONE_LOGIN.test(redirectUri);
}

const oAuthServer = oauthProvider({
  accessTokenExpiresIn: SITE_SESSION_SECONDS,
  advertisedMetadata: { scopes_supported: TOOL_SCOPES },
  // No one registers or edits OAuth clients over HTTP: ours come from migrations, and other tools
  // name themselves with a metadata document.
  clientPrivileges: () => false,
  clientRegistrationDefaultScopes: TOOL_SCOPES,
  consentPage: CONNECT_URL,
  customAccessTokenClaims: ({ referenceId }) =>
    referenceId ? { organization_id: referenceId } : {},
  customTokenResponseFields: () => ({ refresh_token_reuse_seconds: REFRESH_TOKEN_REUSE_SECONDS }),
  disableJwtPlugin: true,
  // The one resource takes only a tool's scopes, so any client may name it.
  enforcePerClientResources: false,
  // The provider refuses refresh tokens without the authorization code grant enabled.
  grantTypes: ["authorization_code", "refresh_token"],
  loginPage: CONNECT_URL,
  postLogin: {
    consentReferenceId: ({ scopes }) => {
      if (!needsCompany(scopes)) {
        return;
      }

      const organizationId = readChosenCompany();

      if (!organizationId) {
        throw new APIError("BAD_REQUEST", {
          error: "invalid_request",
          error_description: "choose a company first",
        });
      }

      return organizationId;
    },
    page: CONNECT_URL,
    shouldRedirect: ({ scopes }) => needsCompany(scopes) && !readChosenCompany(),
  },
  refreshTokenReuseInterval: REFRESH_TOKEN_REUSE_SECONDS,
  resourcePrivileges: () => false,
  // The other apps only read the row, so they skip its check when they start.
  ...(process.env.ZOONK_APP === undefined || process.env.ZOONK_APP === "api"
    ? { resources: [{ allowedScopes: TOOL_SCOPES, identifier: MCP_URL, name: "Zoonk for Brands" }] }
    : {}),
  scopeExpirations: SCOPE_LIVES,
  scopes: Object.keys(SCOPE_LIVES),
  validateRedirectUri: (redirectUri, registered, matches) =>
    matches || isMuseLogin(redirectUri, registered),
});

/** Tools such as Claude and ChatGPT name themselves with the address of a document they publish. */
const toolDiscovery = cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" });

/**
 * A key-bound (DPoP) token counts only with a proof of its key, which our routes don't ask for, and
 * the provider has no setting to refuse them.
 */
async function readAccessToken(ctx: GenericEndpointContext, token: string, clientId?: string) {
  const api = getOAuthProviderApi(ctx, oAuthServer.options);
  const { data, error } = await safeAsync(async () => api.validateAccessToken(token, clientId));

  if (error && !isAPIError(error)) {
    throw error;
  }

  if (!data?.active || typeof data.sub !== "string" || data.cnf !== undefined) {
    return null;
  }

  return {
    clientId: String(data.client_id),
    organizationId: getString(data, "organization_id"),
    scopes: typeof data.scope === "string" ? data.scope.split(" ") : [],
    userId: data.sub,
  };
}

/**
 * Checks a CLI access token in-process for core's staff capabilities. Server-only, so it isn't
 * reachable over HTTP.
 */
function cliAccessTokenPlugin() {
  return {
    endpoints: {
      verifyCliAccessToken: createAuthEndpoint(
        "/cli/verify-access-token",
        { body: z.object({ token: z.string() }), metadata: { SERVER_ONLY: true }, method: "POST" },
        async (ctx) => {
          const access = await readAccessToken(ctx, ctx.body.token, CLI_CLIENT_ID);

          return ctx.json(
            access && { clientId: CLI_CLIENT_ID, scopes: access.scopes, userId: access.userId },
          );
        },
      ),
    },
    id: "cli-access-token",
  } satisfies BetterAuthPlugin;
}

/**
 * Checks the token of a company's AI tool in-process. A tool works for the one company its person
 * picked; only our CLI names the company with each command, so only its tokens carry none.
 */
function brandAccessTokenPlugin() {
  return {
    endpoints: {
      verifyBrandAccessToken: createAuthEndpoint(
        "/brand/verify-access-token",
        { body: z.object({ token: z.string() }), metadata: { SERVER_ONLY: true }, method: "POST" },
        async (ctx) => {
          const access = await readAccessToken(ctx, ctx.body.token);
          const scopes = access?.scopes.filter((scope) => isBrandScope(scope)) ?? [];
          const organizationId = access?.organizationId ?? null;

          if (
            !access ||
            scopes.length === 0 ||
            (organizationId === null && access.clientId !== BRANDS_CLI_CLIENT_ID)
          ) {
            return ctx.json(null);
          }

          return ctx.json({ ...access, organizationId, scopes });
        },
      ),
    },
    id: "brand-access-token",
  } satisfies BetterAuthPlugin;
}

/** OAuth logins for our CLIs and for the AI tools companies use. Their tokens are never sessions. */
export const oAuthPlugins = [
  oAuthServer,
  toolDiscovery,
  oauthDeviceAuthorization({ verificationUri: APPROVAL_URL }),
  cliAccessTokenPlugin(),
  brandAccessTokenPlugin(),
] as const;
