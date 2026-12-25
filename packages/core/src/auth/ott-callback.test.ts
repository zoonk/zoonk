import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { USAGE_DATA_COOKIE } from "@zoonk/utils/usage-data";
import { cookies, headers } from "next/headers";
import { type NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { trackServerEvent } from "../analytics/server";
import { verifyOneTimeTokenCallback } from "./ott-callback";
import { getLoginStateCookieName } from "./ott-state";

const authMocks = vi.hoisted(() => ({ verifyOneTimeToken: vi.fn() }));

vi.mock("@zoonk/auth", () => ({
  auth: { api: { verifyOneTimeToken: authMocks.verifyOneTimeToken } },
}));

const STATE = "login-state";
const OTHER_TAB_STATE = "other-tab-state";

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";

/** The browser opened both logins, so a name they shared would keep only the last. */
const BROWSER_COOKIES = new Map(
  [STATE, OTHER_TAB_STATE].map((value) => {
    const name = getLoginStateCookieName(value);
    return [name, { name, value }];
  }),
);

function callbackRequest(path: string): NextRequest {
  return {
    cookies: BROWSER_COOKIES,
    headers: new Headers({ "accept-language": "pt-BR" }),
    nextUrl: new URL(path, "http://localhost:3000"),
  } as unknown as NextRequest;
}

function signedInCallback(userId: string): NextRequest {
  authMocks.verifyOneTimeToken.mockResolvedValue({
    headers: new Headers({ "set-cookie": "session=signed; Path=/" }),
    response: { session: {}, user: { id: userId } },
  });

  return callbackRequest(`/auth/callback?next=%2Ftoday&state=${STATE}&token=one-time`);
}

describe("failed callback recovery", () => {
  it("sends every failed callback back to login, which waits for a press, and leaves the browser's other logins alone", async () => {
    const response = await verifyOneTimeTokenCallback(
      callbackRequest("/auth/callback?token=bad&state=other&next=%2Fplan"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login?error=auth&next=%2Fplan");
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });

  it("preserves a safe destination and rejects an open redirect", async () => {
    const first = await verifyOneTimeTokenCallback(callbackRequest("/auth/callback?next=%2Fplan"));

    expect(first.headers.get("location")).toBe("/login?error=auth&next=%2Fplan");

    const unsafe = await verifyOneTimeTokenCallback(
      callbackRequest("/auth/callback?next=https%3A%2F%2Fevil.example"),
    );

    expect(unsafe.headers.get("location")).toBe("/login?error=auth");
  });
});

describe("a sign-in that breaks on our side", () => {
  it("goes back to login saying so, with the way on kept and no session given", async () => {
    authMocks.verifyOneTimeToken.mockRejectedValueOnce(new Error("Transaction expired"));

    const response = await verifyOneTimeTokenCallback(
      callbackRequest(`/auth/callback?next=%2Ftoday&state=${STATE}&token=one-time`),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login?error=failed&next=%2Ftoday");
    expect(response.headers.getSetCookie()).toHaveLength(1);
  });
});

describe("signed-in callback", () => {
  it("finishes a login while another tab has one open, which can still finish after it", async () => {
    const user = await userFixture();
    const response = await verifyOneTimeTokenCallback(signedInCallback(user.id));
    const setCookies = response.headers.getSetCookie();

    expect(response.headers.get("location")).toBe("/today");

    expect(setCookies).toContainEqual(
      expect.stringContaining(`${getLoginStateCookieName(STATE)}=;`),
    );

    expect(setCookies.join("\n")).not.toContain(OTHER_TAB_STATE);
  });

  it("reports the completed sign-in for the account after the response, from the app's browser", async () => {
    const settle = runDeferredWork();
    const user = await userFixture();
    vi.mocked(headers).mockResolvedValue(new Headers({ "user-agent": BROWSER_USER_AGENT }));

    const response = await verifyOneTimeTokenCallback(signedInCallback(user.id));

    expect(response.headers.get("location")).toBe("/today");
    expect(response.headers.getSetCookie()).toContain("session=signed; Path=/");
    expect(trackServerEvent).not.toHaveBeenCalled();

    await settle();

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        distinctId: user.id,
        name: "Sign In Completed",
        shared: expect.objectContaining({ locale: "pt", platform: "web" }),
      }),
    );
  });

  it("sends nothing when this browser said no, even for an account that said yes", async () => {
    const settle = runDeferredWork();
    const user = await userFixture();
    await learningProfileFixture({ shareUsageData: true, userId: user.id });

    vi.mocked(cookies).mockResolvedValue(
      new Map([[USAGE_DATA_COOKIE, { name: USAGE_DATA_COOKIE, value: "off" }]]) as never,
    );

    await verifyOneTimeTokenCallback(signedInCallback(user.id));
    await settle();

    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});
