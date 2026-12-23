import { createHash, randomBytes } from "node:crypto";
import { MCP_URL } from "../brand-access-contract";
import { acceptConnection } from "../connect-company";
import { auth } from "../testing";

const VERIFIER_BYTES = 32;

/** What Claude publishes about itself, for the document fetch tests answer instead of the network. */
export const TOOL_CLIENT_ID = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const TOOL_CALLBACK = "https://claude.ai/api/mcp/auth_callback";

export function fetchToolMetadata(url: string | URL | Request): Promise<Response> {
  const clientId = url instanceof Request ? url.url : String(url);

  return Promise.resolve(
    Response.json({
      client_id: clientId,
      client_name: "Claude",
      client_uri: "https://claude.ai",
      grant_types: ["authorization_code", "refresh_token"],
      redirect_uris: [TOOL_CALLBACK],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  );
}

/** The cookies of someone signed in on the API's pages, where a tool asks to connect. */
export async function toolBrowser(user: { email: string; password: string }): Promise<Headers> {
  const signedIn = await auth.api.signInEmail({
    body: { email: user.email, password: user.password },
    returnHeaders: true,
  });

  const cookie = signedIn.headers
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .join("; ");

  return new Headers({ cookie });
}

/** What a tool opens in the browser, and the address it gets back. */
export async function askToConnect({
  browser,
  clientId = TOOL_CLIENT_ID,
  hasProof = true,
  redirectUri = TOOL_CALLBACK,
  scope,
}: {
  browser: Headers;
  clientId?: string;
  hasProof?: boolean;
  redirectUri?: string;
  scope?: string;
}): Promise<{ url: URL; verifier: string }> {
  const verifier = randomBytes(VERIFIER_BYTES).toString("base64url");
  const headers = new Headers(browser);
  headers.set("accept", "application/json");

  const answer = await auth.api.oauth2Authorize({
    body: {
      client_id: clientId,
      redirect_uri: redirectUri,
      resource: MCP_URL,
      response_type: "code",
      state: "a-state",
      ...(hasProof && {
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
      }),
      ...(scope && { scope }),
    },
    headers,
    method: "POST",
  });

  if (!("url" in answer) || typeof answer.url !== "string") {
    throw new Error("Expected an address to open");
  }

  return { url: new URL(answer.url), verifier };
}

/** A tool connected to one company, through the page a person presses Connect on. */
export async function connectedToolFixture({
  clientId = TOOL_CLIENT_ID,
  organizationId,
  redirectUri = TOOL_CALLBACK,
  scope,
  user,
}: {
  clientId?: string;
  organizationId: string;
  redirectUri?: string;
  scope?: string;
  user: { email: string; password: string };
}): Promise<{ accessToken: string; expiresIn: number; refreshToken: string; scope: string }> {
  const browser = await toolBrowser(user);
  const { url, verifier } = await askToConnect({ browser, clientId, redirectUri, scope });

  const back = await acceptConnection({
    headers: browser,
    oauthQuery: url.search.slice(1),
    organizationId,
  });

  const code = back && new URL(back).searchParams.get("code");

  if (!code) {
    throw new Error(`Expected a code, got ${String(back)}`);
  }

  const tokens = await auth.api.oauth2Token({
    body: {
      client_id: clientId,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      resource: MCP_URL,
    },
  });

  return {
    accessToken: tokens.access_token,
    expiresIn: tokens.expires_in,
    refreshToken: tokens.refresh_token ?? "",
    scope: tokens.scope,
  };
}

export function refreshTool({
  clientId = TOOL_CLIENT_ID,
  refreshToken,
}: {
  clientId?: string;
  refreshToken: string;
}) {
  return auth.api.oauth2Token({
    body: { client_id: clientId, grant_type: "refresh_token", refresh_token: refreshToken },
  });
}
