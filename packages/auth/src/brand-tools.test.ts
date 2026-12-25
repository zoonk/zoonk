import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import {
  TOOL_CLIENT_ID,
  askToConnect,
  connectedToolFixture,
  refreshTool,
  toolBrowser,
} from "./_test-utils/brand-tools";
import {
  BRANDS_CLI_CLIENT_ID,
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
  CONNECT_PATH,
} from "./brand-access-contract";
import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "./cli-login-contract";
import { oAuthPlugins } from "./plugins/oauth";
import { SITE_SCOPE } from "./site-login";
import { auth } from "./testing";

vi.mock("@zoonk/auth", () => import("./testing"));

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } = await import("./_test-utils/brand-tools");
  return { fetchClientMetadataResource: fetchToolMetadata };
});

const DESKTOP_APP = { clientId: "zoonk-cursor", redirectUri: "http://localhost:8787/callback" };
const GROK = { clientId: "zoonk-grok", redirectUri: "http://127.0.0.1:52113/callback" };

const MUSE = {
  clientId: "zoonk-muse",
  redirectUri: "http://127.0.0.1:52113/oauth/callback/aB3-_x",
};

const TOOL_SCOPE = `${BRAND_READ_SCOPE} ${BRAND_PROPOSE_SCOPE} offline_access`;

async function person() {
  const user = { email: `${randomUUID()}@example.test`, password: randomUUID() };
  const account = await auth.api.signUpEmail({ body: { ...user, name: "Mira" } });
  return { ...user, id: account.user.id };
}

function readToken(token: string) {
  return auth.api.verifyBrandAccessToken({ body: { token } });
}

describe("AI tools of a company", () => {
  it("gives a tool one hour at a time in the one company its person picked", async () => {
    const user = await person();
    const organizationId = randomUUID();
    const tool = await connectedToolFixture({ organizationId, user });

    expect(tool).toMatchObject({ expiresIn: 3600, scope: TOOL_SCOPE });

    const access = {
      clientId: TOOL_CLIENT_ID,
      organizationId,
      scopes: [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE],
      userId: user.id,
    };

    await expect(readToken(tool.accessToken)).resolves.toStrictEqual(access);

    const renewed = await refreshTool(tool);

    expect(renewed.expires_in).toBe(3600);
    await expect(readToken(renewed.access_token)).resolves.toStrictEqual(access);
  });

  it("asks which company every time, even one the same tool already has", async () => {
    const user = await person();
    await connectedToolFixture({ organizationId: randomUUID(), user });

    const { url } = await askToConnect({ browser: await toolBrowser(user) });

    expect(url.pathname).toBe(CONNECT_PATH);
    expect(url.searchParams.get("code")).toBeNull();
  });

  it("refuses a consent that names no company", async () => {
    const user = await person();
    const browser = await toolBrowser(user);
    const { url } = await askToConnect({ browser });

    await expect(
      auth.api.oauth2Consent({
        body: { accept: true, oauth_query: url.search.slice(1) },
        headers: browser,
      }),
    ).rejects.toMatchObject({ body: { error_description: "choose a company first" } });

    await expect(
      db.$count(tables.oauthConsents, eq(tables.oauthConsents.userId, user.id)),
    ).resolves.toBe(0);
  });

  it.each([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE, STAFF_REPAIR_SCOPE, SITE_SCOPE])(
    "never offers a tool %s",
    async (scope) => {
      const browser = await toolBrowser(await person());

      const asked = await Promise.all([
        askToConnect({ browser, scope }),
        askToConnect({ browser, scope: `${BRAND_READ_SCOPE} ${scope}` }),
        askToConnect({ browser, ...DESKTOP_APP, scope }),
        askToConnect({ browser, ...GROK, scope }),
        askToConnect({ browser, ...MUSE, scope }),
      ]);

      const errors = new Set(asked.map(({ url }) => url.searchParams.get("error")));

      expect([...errors]).toStrictEqual(["invalid_scope"]);

      await expect(
        auth.api.deviceCode({ body: { client_id: BRANDS_CLI_CLIENT_ID, scope } }),
      ).rejects.toMatchObject({ statusCode: 400 });
    },
  );

  it.each([GROK, MUSE])("lets $clientId in with the id it was given", async (client) => {
    const user = await person();
    const organizationId = randomUUID();
    const tool = await connectedToolFixture({ ...client, organizationId, user });

    expect(tool).toMatchObject({ expiresIn: 3600, scope: TOOL_SCOPE });

    await expect(readToken(tool.accessToken)).resolves.toMatchObject({
      clientId: client.clientId,
      organizationId,
    });

    await expect(refreshTool({ ...client, ...tool })).resolves.toMatchObject({ expires_in: 3600 });
  });

  it.each([
    [GROK.clientId, "https://tool.example/callback"],
    [GROK.clientId, "http://127.0.0.1.tool.example:52113/callback"],
    [GROK.clientId, "http://192.168.1.20:52113/callback"],
    [GROK.clientId, MUSE.redirectUri],
    [MUSE.clientId, "https://tool.example/oauth/callback/aB3"],
    [MUSE.clientId, "http://127.0.0.1.tool.example:52113/oauth/callback/aB3"],
    [MUSE.clientId, "http://127.0.0.1:52113@tool.example/oauth/callback/aB3"],
    [MUSE.clientId, "http://127.0.0.1:52113/oauth/callback/aB3/../../elsewhere"],
    [MUSE.clientId, GROK.redirectUri],
    [TOOL_CLIENT_ID, MUSE.redirectUri],
  ])("never sends %s's answer to %s", async (clientId, redirectUri) => {
    const browser = await toolBrowser(await person());

    const url = await askToConnect({ browser, clientId, redirectUri }).then(
      (asked) => asked.url,
      () => null,
    );

    expect(url?.pathname).not.toBe(CONNECT_PATH);
    expect(url?.origin).not.toBe(new URL(redirectUri).origin);
  });

  it.each([DESKTOP_APP, GROK, MUSE])(
    "refuses $clientId without the proof only its own login holds",
    async (client) => {
      const browser = await toolBrowser(await person());
      const { url } = await askToConnect({ browser, ...client, hasProof: false });

      expect(url.searchParams.get("error")).toBe("invalid_request");
    },
  );

  it("is neither a session nor a staff login", async () => {
    const { accessToken } = await connectedToolFixture({
      organizationId: randomUUID(),
      user: await person(),
    });

    const headers = new Headers({ authorization: `Bearer ${accessToken}` });

    await expect(auth.api.getSession({ headers })).resolves.toBeNull();

    await expect(
      auth.api.verifyCliAccessToken({ body: { token: accessToken } }),
    ).resolves.toBeNull();
  });

  it("ends every token but a site login's within the hour", () => {
    const [oAuthServer] = oAuthPlugins;
    const { scopeExpirations, scopes } = oAuthServer.options;

    const longer = scopes?.filter(
      (scope) => scopeExpirations?.[scope as keyof typeof scopeExpirations] !== "1h",
    );

    expect(longer).toStrictEqual([SITE_SCOPE]);
  });
});
