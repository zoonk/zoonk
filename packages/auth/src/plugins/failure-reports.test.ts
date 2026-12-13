import { randomUUID } from "node:crypto";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { betterAuth } from "better-auth/minimal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { createEmailOTPPlugin } from "../email-otp-plugin";
import { toCookieHeaders } from "../guests/_test-utils/guest-auth";
import { baseAuthConfig, baseAuthPlugins } from "../server";
import { sendVerificationOTP } from "./otp";

/** Email delivery requires Next's request context; codes and their storage stay real. */
vi.mock("./otp", () => ({ sendVerificationOTP: vi.fn() }));

const BASE_URL = "http://localhost:3000";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

const auth = betterAuth({
  ...baseAuthConfig,
  baseURL: BASE_URL,
  plugins: [...baseAuthPlugins, createEmailOTPPlugin({ storeOTP: "encrypted" })],
  rateLimit: { enabled: false },
  secret: "failure-reports-test-secret-with-enough-entropy",
  socialProviders: {
    google: { clientId: "google-client-id", clientSecret: "google-client-secret" },
  },
});

function authUrl(path: string) {
  return `${BASE_URL}${BETTER_AUTH_BASE_PATH}${path}`;
}

/** Google answers the code exchange with `answer`; every other request goes out as usual. */
function mockGoogleToken(answer: Response) {
  const realFetch = globalThis.fetch;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
    new Request(input, init).url.startsWith(GOOGLE_TOKEN_ENDPOINT)
      ? answer
      : realFetch(input, init),
  );
}

/** Starts a browser's Google sign-in, then lands on its callback with `query`. */
async function returnFromGoogle(query: Record<string, string>, callbackURL = "/") {
  const { headers, response } = await auth.api.signInSocial({
    body: { callbackURL, provider: "google" },
    returnHeaders: true,
  });

  const state = new URL(response.url ?? "").searchParams.get("state") ?? "";
  const callback = new URL(authUrl("/callback/google"));
  callback.search = new URLSearchParams({ ...query, state }).toString();

  return auth.handler(new Request(callback, { headers: toCookieHeaders(headers) }));
}

/** Starts a browser's Google sign-in and returns its state and the cookies that keep it. */
async function startGoogleSignIn() {
  const { headers, response } = await auth.api.signInSocial({
    body: { callbackURL: "/", provider: "google" },
    returnHeaders: true,
  });

  return {
    cookies: toCookieHeaders(headers),
    state: new URL(response.url ?? "").searchParams.get("state") ?? "",
  };
}

/** A provider that posts its callback; the browser then follows each redirect it's sent. */
async function postToCallback({
  cookies,
  fields,
}: {
  cookies: Headers;
  fields: Record<string, string>;
}) {
  const posted = await auth.handler(
    new Request(authUrl("/callback/google"), {
      body: new URLSearchParams(fields),
      headers: {
        ...Object.fromEntries(cookies),
        "content-type": "application/x-www-form-urlencoded",
      },
      method: "POST",
    }),
  );

  const location = new URL(posted.headers.get("location") ?? "", BASE_URL);
  const followed = await auth.handler(new Request(location, { headers: cookies }));

  return { followed, location };
}

describe("auth failure reports", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports a Google sign-in whose code exchange failed, though it answers with a redirect", async () => {
    mockGoogleToken(new Response("Service unavailable", { status: 503 }));
    const reports = recordFailureReports();

    const response = await returnFromGoogle({ code: "learner-code" });

    expect(response.headers.get("location")).toContain("error=invalid_code");

    expect(reports).toStrictEqual([
      expect.objectContaining({ key: "invalid_code", operation: "Social sign-in failed" }),
    ]);
  });

  it("reports nothing for a sign-in that worked and returns where an error code already was", async () => {
    const email = `failure-reports-${randomUUID()}@zoonk.test`;
    const claims = { email, email_verified: true, name: "Ada", sub: randomUUID() };
    const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");

    mockGoogleToken(
      Response.json({ access_token: "token", expires_in: 3600, id_token: `e30.${payload}.` }),
    );

    const reports = recordFailureReports();

    const response = await returnFromGoogle({ code: "learner-code" }, "/?error=server_error");

    expect(response.headers.get("location")).toBe("/?error=server_error");
    expect(reports).toStrictEqual([]);
  });

  it("reports a provider's posted failure once, when the sign-in ends, not when it's passed on", async () => {
    const { cookies, state } = await startGoogleSignIn();
    const reports = recordFailureReports();

    const { followed, location } = await postToCallback({
      cookies,
      fields: { error: "server_error", state },
    });

    expect(location.pathname).toBe(`${BETTER_AUTH_BASE_PATH}/callback/google`);
    expect(followed.headers.get("location")).toContain("error=server_error");

    expect(reports).toStrictEqual([
      expect.objectContaining({ key: "server_error", operation: "Social sign-in failed" }),
    ]);
  });

  it("reports nothing for a posted failure whose state isn't ours", async () => {
    const { cookies } = await startGoogleSignIn();
    const reports = recordFailureReports();

    const { followed } = await postToCallback({
      cookies,
      fields: { error: "server_error", state: "not-our-state" },
    });

    expect(followed.headers.get("location")).not.toContain("error=server_error");
    expect(reports).toStrictEqual([]);
  });

  it("reports nothing when the learner denies Google's consent", async () => {
    const reports = recordFailureReports();

    const response = await returnFromGoogle({ error: "access_denied" });

    expect(response.headers.get("location")).toContain("error=access_denied");
    expect(reports).toStrictEqual([]);
  });

  it("reports nothing for another endpoint's redirect that carries a provider's error code", async () => {
    const reports = recordFailureReports();
    const verify = new URL(authUrl("/verify-email"));

    verify.search = new URLSearchParams({
      callbackURL: "/?error=server_error",
      token: "not-a-token",
    }).toString();

    const response = await auth.handler(new Request(verify));

    expect(response.headers.get("location")).toContain("error=server_error");
    expect(reports).toStrictEqual([]);
  });

  it("reports nothing for a wrong sign-in code", async () => {
    const email = `failure-reports-${randomUUID()}@zoonk.test`;
    await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
    const sent = vi.mocked(sendVerificationOTP).mock.calls.at(-1)?.[0].otp;
    const reports = recordFailureReports();

    const response = await auth.handler(
      new Request(authUrl("/sign-in/email-otp"), {
        body: JSON.stringify({ email, otp: sent === "000000" ? "111111" : "000000" }),
        headers: { "content-type": "application/json", origin: BASE_URL },
        method: "POST",
      }),
    );

    expect(response.status).toBe(400);
    expect(reports).toStrictEqual([]);
  });

  it("reports a request that crashes, under no code but its stack", async () => {
    const reports = recordFailureReports();
    const crash = new Error("The database went away");

    vi.spyOn(auth.options.hooks ?? {}, "before").mockRejectedValueOnce(crash);

    const response = await auth.handler(
      new Request(authUrl("/sign-in/email-otp"), {
        body: JSON.stringify({ email: "crash@zoonk.test", otp: "000000" }),
        headers: { "content-type": "application/json", origin: BASE_URL },
        method: "POST",
      }),
    );

    expect(response.status).toBe(500);

    expect(reports).toStrictEqual([
      expect.objectContaining({ error: crash, key: undefined, operation: "Auth request failed" }),
    ]);
  });
});
