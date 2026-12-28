import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { betterAuth } from "better-auth/minimal";
import { describe, expect, it } from "vitest";
import { browserRequest } from "../_test-utils/browser-request";
import { plainPasswords } from "../_test-utils/plain-passwords";
import { SESSION_EXPIRES_IN_DAYS } from "../config";
import { baseAuthConfig, baseAuthPlugins, fullPlugins } from "../server";
import { SESSION_HINT_COOKIE } from "../session-hint";

const ORIGIN = "http://localhost:3000";
const SECRET = "session-hint-plugin-test-secret-with-enough-entropy";
const SESSION_COOKIE = "better-auth.session_token";
const SESSION_MAX_AGE = String(60 * 60 * 24 * SESSION_EXPIRES_IN_DAYS);
const PASSWORD = "session-hint-password";

const auth = betterAuth({
  ...baseAuthConfig,
  baseURL: ORIGIN,
  emailAndPassword: plainPasswords,
  plugins: [...baseAuthPlugins, ...fullPlugins],
  rateLimit: { enabled: false },
  secret: SECRET,
});

type SetCookie = { attributes: Map<string, string>; value: string };

function readSetCookies(response: Response): Map<string, SetCookie> {
  return new Map(
    response.headers.getSetCookie().map((header) => {
      const [pair = "", ...attributes] = header.split(";").map((part) => part.trim());
      const [name = "", ...value] = pair.split("=");

      const parsed = attributes.map((attribute) => {
        const [key = "", ...rest] = attribute.split("=");
        return [key.toLowerCase(), rest.join("=")] as const;
      });

      return [name, { attributes: new Map(parsed), value: value.join("=") }];
    }),
  );
}

function toCookieHeader(response: Response): string {
  return [...readSetCookies(response)]
    .filter(([, cookie]) => cookie.attributes.get("max-age") !== "0")
    .map(([name, cookie]) => `${name}=${cookie.value}`)
    .join("; ");
}

async function signUp() {
  const email = `session-hint-${randomUUID()}@example.test`;

  const response = await browserRequest(auth, {
    body: { email, name: "Learner", password: PASSWORD },
    path: "/sign-up/email",
  });

  const { user } = await response.json();

  return { cookie: toCookieHeader(response), email, response, userId: String(user.id) };
}

function getHint(response: Response): SetCookie | undefined {
  return readSetCookies(response).get(SESSION_HINT_COOKIE);
}

function expectHintBesideSession(response: Response) {
  const cookies = readSetCookies(response);
  const session = cookies.get(SESSION_COOKIE);
  const hint = cookies.get(SESSION_HINT_COOKIE);

  expect(session?.value).toBeTruthy();
  expect(hint?.value).toBe("1");
  expect(hint?.attributes.get("max-age")).toBe(session?.attributes.get("max-age"));
  expect(hint?.attributes.get("path")).toBe("/");
  expect(hint?.attributes.get("samesite")?.toLowerCase()).toBe("lax");
  expect(hint?.attributes.has("httponly")).toBe(false);
}

/** Old enough for the next read to renew it. */
async function makeRenewable(userId: string) {
  await db
    .update(tables.sessions)
    .set({ expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 20) })
    .where(eq(tables.sessions.userId, userId));
}

describe("session hint", () => {
  it("says 1 for a learner who signs in, for as long as their session, on every sign-in", async () => {
    const { email, response } = await signUp();

    expectHintBesideSession(response);

    expect(readSetCookies(response).get(SESSION_COOKIE)?.attributes.get("max-age")).toBe(
      SESSION_MAX_AGE,
    );

    const again = await browserRequest(auth, {
      body: { email, password: PASSWORD },
      path: "/sign-in/email",
    });

    expectHintBesideSession(again);

    const brief = await browserRequest(auth, {
      body: { email, password: PASSWORD, rememberMe: false },
      path: "/sign-in/email",
    });

    expectHintBesideSession(brief);

    expect(getHint(brief)?.attributes.has("max-age")).toBe(false);
  });

  it("signs in a browser that still holds a session another app ended", async () => {
    const [old, person] = await Promise.all([signUp(), signUp()]);
    const held = `${SESSION_COOKIE}=${readSetCookies(old.response).get(SESSION_COOKIE)?.value}`;
    await db.delete(tables.sessions).where(eq(tables.sessions.userId, old.userId));

    const response = await browserRequest(auth, {
      body: { email: person.email, password: PASSWORD },
      cookie: held,
      path: "/sign-in/email",
    });

    expectHintBesideSession(response);

    const read = await browserRequest(auth, {
      cookie: toCookieHeader(response),
      method: "GET",
      path: "/get-session",
    });

    await expect(read.json()).resolves.toMatchObject({ user: { id: person.userId } });
  });

  it("leaves a session ended when the request that ends it had just renewed it", async () => {
    const { response: signedUp, userId } = await signUp();

    await makeRenewable(userId);

    const response = await browserRequest(auth, {
      cookie: `${SESSION_COOKIE}=${readSetCookies(signedUp).get(SESSION_COOKIE)?.value}`,
      path: "/revoke-sessions",
    });

    expect(response.status).toBe(200);
    expect(readSetCookies(response).get(SESSION_COOKIE)?.value).toBeFalsy();
    expect(readSetCookies(response).get("better-auth.session_data")?.value).toBeFalsy();
  });

  it("says nobody when signing out deletes the session cookie", async () => {
    const { cookie } = await signUp();

    const response = await browserRequest(auth, { cookie, path: "/sign-out" });
    const cookies = readSetCookies(response);

    expect(cookies.get(SESSION_COOKIE)?.attributes.get("max-age")).toBe("0");
    expect(cookies.get(SESSION_HINT_COOKIE)?.value).toBe("0");
    expect(cookies.get(SESSION_HINT_COOKIE)?.attributes.has("max-age")).toBe(false);
  });

  it("says 1 again when a session read renews the session cookie", async () => {
    const { response: signedUp, userId } = await signUp();
    const session = readSetCookies(signedUp).get(SESSION_COOKIE);

    await makeRenewable(userId);

    const response = await browserRequest(auth, {
      cookie: `${SESSION_COOKIE}=${session?.value}`,
      method: "GET",
      path: "/get-session",
    });

    await expect(response.clone().json()).resolves.toMatchObject({ user: { id: userId } });

    expectHintBesideSession(response);
  });

  it("writes nothing on a session read that keeps the session, or finds none without a hint", async () => {
    const { cookie } = await signUp();

    const responses = await Promise.all([
      browserRequest(auth, {
        cookie,
        method: "GET",
        path: "/get-session?disableCookieCache=true&disableRefresh=true",
      }),
      browserRequest(auth, { method: "GET", path: "/get-session" }),
      browserRequest(auth, {
        cookie: `${SESSION_HINT_COOKIE}=0`,
        method: "GET",
        path: "/get-session",
      }),
    ]);

    for (const response of responses) {
      expect(response.headers.getSetCookie()).toStrictEqual([]);
    }
  });

  it("says nobody when a session read finds the session gone and deletes its cookie", async () => {
    const { cookie, userId } = await signUp();
    await db.delete(tables.sessions).where(eq(tables.sessions.userId, userId));

    const response = await browserRequest(auth, {
      cookie,
      method: "GET",
      path: "/get-session?disableCookieCache=true&disableRefresh=true",
    });

    const cookies = readSetCookies(response);

    expect(cookies.get(SESSION_COOKIE)?.attributes.get("max-age")).toBe("0");
    expect(cookies.get(SESSION_HINT_COOKIE)?.value).toBe("0");
  });

  it("drops a hint saying a session kept without one when a session read finds none, never saying nobody", async () => {
    const response = await browserRequest(auth, {
      cookie: `${SESSION_HINT_COOKIE}=1`,
      method: "GET",
      path: "/get-session?disableCookieCache=true&disableRefresh=true",
    });

    expect(readSetCookies(response).has(SESSION_COOKIE)).toBe(false);
    expect(getHint(response)).toMatchObject({ value: "" });
    expect(getHint(response)?.attributes.get("max-age")).toBe("0");
  });

  it("leaves the hint alone when a response doesn't touch the session cookie", async () => {
    const { cookie, email } = await signUp();

    const [failed, unrelated] = await Promise.all([
      browserRequest(auth, { body: { email, password: "wrong-password" }, path: "/sign-in/email" }),
      browserRequest(auth, { cookie, method: "GET", path: "/ok" }),
    ]);

    expect(failed.status).toBe(401);

    for (const response of [failed, unrelated]) {
      expect(getHint(response)).toBeUndefined();
    }
  });
});
