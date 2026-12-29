import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { betterAuth } from "better-auth/minimal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { plainPasswords } from "../_test-utils/plain-passwords";
import { BETTER_AUTH_BASE_PATH } from "../config";
import {
  passkeyFixture,
  signApproval,
  signRegistration,
} from "../passkeys/_test-utils/passkey-authenticator";
import { PASSKEY_ATTEMPT_HEADER } from "../passkeys/passkey-attempt-contract";
import { PASSKEY_REGISTRATION_ORIGIN as ORIGIN, PASSKEY_RP_ID } from "../passkeys/relying-party";
import {
  type RestoreKeyAuthenticator,
  makeRestoreKey,
} from "../restore-keys/_test-utils/restore-key-authenticator";
import { baseAuthConfig, baseAuthPlugins, fullPlugins } from "../server";
import { sendVerificationOTP } from "./otp";

/** Email delivery requires Next's request context. */
vi.mock("./otp", () => ({ sendVerificationOTP: vi.fn() }));

const auth = betterAuth({
  ...baseAuthConfig,
  baseURL: ORIGIN,
  emailAndPassword: plainPasswords,
  plugins: [...baseAuthPlugins, ...fullPlugins],
  rateLimit: { enabled: false },
  secret: "passkey-change-plugin-test-secret-with-enough-entropy",
});

type Change = { action: "add" } | { action: "delete"; passkeyId: string };

/** Staff approve changes with their passkeys, so theirs take the strictest confirmation. */
function signUpStaff(existingEmail?: string) {
  return signUp({ existingEmail, role: "admin" });
}

/** A signed-in browser: every request carries the cookies the earlier ones set, as a page's do. */
async function signUp({
  existingEmail,
  role = "user",
}: { existingEmail?: string; role?: "admin" | "user" } = {}) {
  const cookies = new Map<string, string>();

  async function request(path: string, body?: unknown, headers?: Record<string, string>) {
    const response = await auth.handler(
      new Request(`${ORIGIN}${BETTER_AUTH_BASE_PATH}${path}`, {
        body: body ? JSON.stringify(body) : undefined,
        headers: {
          "content-type": "application/json",
          cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
          origin: ORIGIN,
          ...headers,
        },
        method: body ? "POST" : "GET",
      }),
    );

    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";");
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }

    const json: unknown = await response.json().catch(() => null);
    return { body: json, headers: response.headers, status: response.status };
  }

  const email = existingEmail ?? `passkey-change-${randomUUID()}@example.test`;
  const password = "passkey-change-password";

  const { body } = existingEmail
    ? await request("/sign-in/email", { email, password })
    : await request("/sign-up/email", { email, name: "Staff", password });

  const { token, user } = body as { token: string; user: { id: string } };

  await db
    .update(tables.users)
    .set({ emailVerified: true, role })
    .where(eq(tables.users.id, user.id));

  /** Signs in again with a code sent to this address, as the page does before a first passkey. */
  async function enterCode() {
    await request("/email-otp/send-verification-otp", { email, type: "sign-in" });
    const sent = vi.mocked(sendVerificationOTP).mock.calls.findLast(([to]) => to.email === email);
    return request("/sign-in/email-otp", { email, otp: sent?.[0].otp });
  }

  async function registerFirst(key: RestoreKeyAuthenticator) {
    await enterCode();
    return register(key);
  }

  async function register(key: RestoreKeyAuthenticator, headers?: Record<string, string>) {
    const options = await request("/passkey/generate-register-options", undefined, headers);

    if (options.status !== 200) {
      return options;
    }

    const { challenge } = options.body as { challenge: string };

    return request(
      "/passkey/verify-registration",
      { response: signRegistration({ challenge, key, origin: ORIGIN }) },
      headers,
    );
  }

  async function confirm(change: Change, key: RestoreKeyAuthenticator, userVerified = true) {
    const { body: started } = await request("/passkey-change/options", change);
    const { options } = started as { options: { challenge: string } };

    return request("/passkey-change/approval", {
      assertion: signApproval({ challenge: options.challenge, key, origin: ORIGIN, userVerified }),
      change,
    });
  }

  async function passkeys() {
    return db.query.passkeys.findMany({
      orderBy: { createdAt: "asc" },
      where: { userId: user.id },
    });
  }

  return {
    confirm,
    email,
    enterCode,
    passkeys,
    register,
    registerFirst,
    request,
    token,
    userId: user.id,
  };
}

describe("passkey changes", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks for no second code from the session one just opened, for ten minutes and one passkey", async () => {
    const asks = async (browser: Awaited<ReturnType<typeof signUpStaff>>) => {
      const { body } = await browser.request("/passkey-change/options", { action: "add" });
      return (body as { codeNeeded: boolean }).codeNeeded;
    };

    const elsewhere = await signUpStaff();
    const [browser, late] = await Promise.all([signUpStaff(elsewhere.email), signUpStaff()]);
    await Promise.all([browser.enterCode(), late.enterCode()]);

    // Another session of the same account, such as one from Google or on another device.
    await expect(asks(elsewhere)).resolves.toBe(true);
    await expect(elsewhere.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });

    vi.useFakeTimers({ now: Date.now() + 9 * MS_PER_MINUTE, toFake: ["Date"] });

    await expect(asks(browser)).resolves.toBe(false);
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });

    // The account has one now, which confirms the next.
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });

    vi.setSystemTime(Date.now() + 2 * MS_PER_MINUTE);

    await expect(asks(late)).resolves.toBe(true);
    await expect(late.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });
  });

  it("takes an account's first passkey only after an emailed code, and no second one with it", async () => {
    const browser = await signUpStaff();

    await expect(
      browser.request("/passkey-change/options", { action: "add" }),
    ).resolves.toMatchObject({
      body: { codeNeeded: true, codeWorks: true, options: null },
      status: 200,
    });

    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_REQUIRED" },
      status: 403,
    });

    await expect(browser.enterCode()).resolves.toMatchObject({ status: 200 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });

    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_REQUIRED" },
      status: 403,
    });

    await browser.enterCode();

    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });
    await expect(browser.passkeys()).resolves.toHaveLength(1);
  });

  it("adds one more passkey for each confirmation from an existing one", async () => {
    const browser = await signUpStaff();
    const first = makeRestoreKey();
    await browser.registerFirst(first);

    await expect(browser.confirm({ action: "add" }, first)).resolves.toMatchObject({ status: 200 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });
    await expect(browser.passkeys()).resolves.toHaveLength(2);
  });

  it("lets only the session that confirmed spend the confirmation", async () => {
    const browser = await signUpStaff();
    const first = makeRestoreKey();
    await browser.registerFirst(first);
    const other = await signUpStaff(browser.email);

    await expect(browser.confirm({ action: "add" }, first)).resolves.toMatchObject({ status: 200 });

    await expect(other.register(makeRestoreKey())).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_REQUIRED" },
      status: 403,
    });

    // The list would give it the other session's token, and so its confirmation.
    await expect(other.request("/list-sessions")).resolves.toMatchObject({ status: 404 });

    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });
    await expect(browser.passkeys()).resolves.toHaveLength(2);
  });

  it("refuses a browser that was signed out from elsewhere, whatever it had confirmed", async () => {
    const browser = await signUp();
    await browser.registerFirst(makeRestoreKey());
    const [passkey] = await browser.passkeys();
    await browser.enterCode();
    await db.delete(tables.sessions).where(eq(tables.sessions.userId, browser.userId));

    await expect(
      browser.request("/passkey-change/delete", { passkeyId: passkey?.id }),
    ).resolves.toMatchObject({ status: 401 });

    await expect(browser.passkeys()).resolves.toHaveLength(1);
  });

  it("refuses a confirmation without user verification, from another person's passkey, or used twice", async () => {
    const [browser, stranger] = await Promise.all([signUpStaff(), signUpStaff()]);
    const first = makeRestoreKey();
    const theirs = makeRestoreKey();
    await Promise.all([browser.registerFirst(first), stranger.registerFirst(theirs)]);
    const change = { action: "add" } as const;

    await expect(browser.confirm(change, first, false)).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_INVALID" },
      status: 403,
    });

    await expect(browser.confirm(change, theirs)).resolves.toMatchObject({ status: 403 });

    const { body } = await browser.request("/passkey-change/options", change);
    const { options } = body as { options: { challenge: string } };
    const assertion = signApproval({ challenge: options.challenge, key: first, origin: ORIGIN });
    const approval = { assertion, change };

    await expect(browser.request("/passkey-change/approval", approval)).resolves.toMatchObject({
      status: 200,
    });

    await expect(browser.request("/passkey-change/approval", approval)).resolves.toMatchObject({
      status: 403,
    });
  });

  it("refuses a registration started before the account had its first passkey", async () => {
    const browser = await signUpStaff();
    await browser.enterCode();
    const started = await browser.request("/passkey/generate-register-options");
    const { challenge } = started.body as { challenge: string };
    await passkeyFixture(browser.userId);

    await expect(
      browser.request("/passkey/verify-registration", {
        response: signRegistration({ challenge, key: makeRestoreKey(), origin: ORIGIN }),
      }),
    ).resolves.toMatchObject({ body: { code: "PASSKEY_CONFIRMATION_REQUIRED" }, status: 403 });

    await expect(browser.passkeys()).resolves.toHaveLength(1);
  });

  it("asks the account it changes for the confirmation, not another login in the same request", async () => {
    const [victim, thief] = await Promise.all([signUp(), signUp()]);
    await victim.registerFirst(makeRestoreKey());
    const [passkey] = await victim.passkeys();
    const stolen = { authorization: `Bearer ${victim.token}` };
    await thief.enterCode();

    await expect(thief.register(makeRestoreKey(), stolen)).resolves.toMatchObject({ status: 403 });

    await expect(
      thief.request("/passkey-change/delete", { passkeyId: passkey?.id }, stolen),
    ).resolves.toMatchObject({ status: 403 });

    // Better Auth's own address asks for no confirmation at all.
    await expect(
      victim.request("/passkey/delete-passkey", { id: passkey?.id }),
    ).resolves.toMatchObject({ status: 404 });

    await expect(victim.passkeys()).resolves.toStrictEqual([passkey]);
    await expect(thief.passkeys()).resolves.toHaveLength(0);
  });

  it("asks for the emailed code in a browser an app's session was handed to", async () => {
    const [app, page] = await Promise.all([signUpStaff(), signUpStaff()]);
    const authorization = `Bearer ${app.token}`;

    const handed = await app.request("/one-time-token/generate", undefined, {
      authorization,
      cookie: "",
    });

    const { token } = handed.body as { token: string };

    await expect(page.request("/one-time-token/verify", { token })).resolves.toMatchObject({
      body: { user: { id: app.userId } },
      status: 200,
    });

    await expect(page.register(makeRestoreKey())).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_REQUIRED" },
      status: 403,
    });

    await expect(app.passkeys()).resolves.toHaveLength(0);
  });

  it("deletes only the passkey a confirmation names", async () => {
    const browser = await signUpStaff();
    const first = makeRestoreKey();
    await browser.registerFirst(first);
    await browser.confirm({ action: "add" }, first);
    await browser.register(makeRestoreKey());
    const [kept, deleted] = await browser.passkeys();

    if (!kept || !deleted) {
      throw new Error("Expected two passkeys");
    }

    await expect(
      browser.request("/passkey-change/delete", { passkeyId: deleted.id }),
    ).resolves.toMatchObject({ body: { code: "PASSKEY_CONFIRMATION_REQUIRED" }, status: 403 });

    await browser.confirm({ action: "delete", passkeyId: deleted.id }, first);

    await expect(
      browser.request("/passkey-change/delete", { passkeyId: kept.id }),
    ).resolves.toMatchObject({ status: 403 });

    await expect(
      browser.request("/passkey-change/delete", { passkeyId: deleted.id }),
    ).resolves.toMatchObject({
      body: { deletedPasskey: { credentialId: deleted.credentialID, rpId: PASSKEY_RP_ID } },
      status: 200,
    });

    await expect(browser.passkeys()).resolves.toMatchObject([{ id: kept.id }]);
  });

  it("lets a learner without their old passkey replace it with emailed codes, one change for each", async () => {
    const learner = await signUp();
    await learner.registerFirst(makeRestoreKey());
    const [lost] = await learner.passkeys();

    await expect(learner.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });

    await learner.enterCode();

    // They close the device's prompt, then press again.
    await learner.request("/passkey/generate-register-options");

    await expect(learner.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });

    const deletion = { passkeyId: lost?.id };

    await expect(learner.request("/passkey-change/delete", deletion)).resolves.toMatchObject({
      status: 403,
    });

    await learner.enterCode();

    await expect(learner.request("/passkey-change/delete", deletion)).resolves.toMatchObject({
      status: 200,
    });

    await expect(learner.passkeys()).resolves.toHaveLength(1);
  });

  it("logs in once from a login page opened hours earlier, before another tab's", async () => {
    const learner = await signUp();
    const key = makeRestoreKey();
    await learner.registerFirst(key);
    const visitor = await signUp();
    await visitor.request("/sign-out", {});

    const { body, headers } = await visitor.request("/passkey/generate-authenticate-options");
    const { challenge } = body as { challenge: string };
    const attempt = { [PASSKEY_ATTEMPT_HEADER]: headers.get(PASSKEY_ATTEMPT_HEADER) ?? "" };
    await visitor.request("/passkey/generate-authenticate-options");

    vi.useFakeTimers({ now: Date.now() + 120 * MS_PER_MINUTE, toFake: ["Date"] });

    const answer = () =>
      visitor.request(
        "/passkey/verify-authentication",
        { response: signApproval({ challenge, key, origin: ORIGIN }) },
        attempt,
      );

    await expect(answer()).resolves.toMatchObject({
      body: { user: { id: learner.userId } },
      status: 200,
    });

    await expect(answer()).resolves.not.toMatchObject({ status: 200 });
  });

  it("logs in with a passkey, but not a deleted one or without the person's own unlock", async () => {
    const learner = await signUp();
    const key = makeRestoreKey();
    await learner.registerFirst(key);

    const logIn = async (userVerified = true) => {
      const visitor = await signUp();
      await visitor.request("/sign-out", {});
      const { body } = await visitor.request("/passkey/generate-authenticate-options");
      const { challenge } = body as { challenge: string };

      return visitor.request("/passkey/verify-authentication", {
        response: signApproval({ challenge, key, origin: ORIGIN, userVerified }),
      });
    };

    await expect(logIn(false)).resolves.not.toMatchObject({ status: 200 });

    await expect(logIn()).resolves.toMatchObject({
      body: { user: { id: learner.userId } },
      status: 200,
    });

    await db.delete(tables.passkeys).where(eq(tables.passkeys.userId, learner.userId));

    await expect(logIn()).resolves.toMatchObject({
      body: { code: "PASSKEY_NOT_FOUND" },
      status: 401,
    });
  });
});

describe("staff authority", () => {
  it.each([
    "/admin/set-role",
    "/admin/update-user",
    "/admin/create-user",
    "/admin/ban-user",
    "/admin/unban-user",
  ] as const)("blocks the unused authority-changing endpoint %s", async (path) => {
    const admin = await signUp();
    await db.update(tables.users).set({ role: "admin" }).where(eq(tables.users.id, admin.userId));
    const agent = await signUp();
    const email = `blocked-staff-${randomUUID()}@example.test`;

    const bodies = {
      "/admin/ban-user": { banExpiresIn: -1, userId: agent.userId },
      "/admin/create-user": { email, name: "Agent", role: "admin" },
      "/admin/set-role": { role: "admin", userId: agent.userId },
      "/admin/unban-user": { userId: agent.userId },
      "/admin/update-user": { data: { role: "admin" }, userId: agent.userId },
    };

    const body = bodies[path];

    await expect(admin.request(path, body)).resolves.toMatchObject({
      body: { code: "STAFF_AUTHORITY_LOCKED" },
      status: 403,
    });

    await expect(
      db.query.users.findFirst({ where: { id: agent.userId } }).then(foundRow),
    ).resolves.toMatchObject({ role: "user" });

    await expect(db.query.users.findFirst({ where: { email } })).resolves.toBeUndefined();
  });

  it("refuses impersonation, which would let a session act as anyone", async () => {
    const admin = await signUp();
    const learner = await signUp();
    await db.update(tables.users).set({ role: "admin" }).where(eq(tables.users.id, admin.userId));

    await expect(
      admin.request("/admin/impersonate-user", { userId: learner.userId }),
    ).resolves.toMatchObject({ body: { code: "STAFF_AUTHORITY_LOCKED" }, status: 403 });

    await expect(
      db.$count(tables.sessions, eq(tables.sessions.userId, learner.userId)),
    ).resolves.toBe(1);

    await expect(admin.request("/admin/stop-impersonating", {})).resolves.not.toMatchObject({
      body: { code: "STAFF_AUTHORITY_LOCKED" },
    });
  });
});
