import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { betterAuth } from "better-auth/minimal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BETTER_AUTH_BASE_PATH } from "../config";
import {
  passkeyFixture,
  signApproval,
  signRegistration,
} from "../passkeys/_test-utils/passkey-authenticator";
import { PASSKEY_REGISTRATION_ORIGIN as ORIGIN } from "../passkeys/relying-party";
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
  emailAndPassword: {
    enabled: true,
    password: {
      hash: async (password) => password,
      verify: async ({ hash, password }) => hash === password,
    },
  },
  plugins: [...baseAuthPlugins, ...fullPlugins],
  rateLimit: { enabled: false },
  secret: "passkey-change-plugin-test-secret-with-enough-entropy",
});

type Change = { action: "add" } | { action: "delete"; passkeyId: string };

/** A signed-in browser: every request carries the cookies the earlier ones set, as a page's do. */
async function signUp(existingEmail?: string) {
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
    return { body: json, status: response.status };
  }

  const email = existingEmail ?? `passkey-change-${randomUUID()}@example.test`;
  const password = "passkey-change-password";

  const { body } = existingEmail
    ? await request("/sign-in/email", { email, password })
    : await request("/sign-up/email", { email, name: "Staff", password });

  const { token, user } = body as { token: string; user: { id: string } };
  await found(prisma.orm.public.User.where({ id: user.id }).updateAll({ emailVerified: true }));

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

  async function register(key: RestoreKeyAuthenticator) {
    const options = await request("/passkey/generate-register-options");

    if (options.status !== 200) {
      return options;
    }

    const { challenge } = options.body as { challenge: string };

    return request("/passkey/verify-registration", {
      response: signRegistration({ challenge, key, origin: ORIGIN }),
    });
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
    return prisma.orm.public.Passkey.where({ userId: user.id })
      .orderBy((row) => row.createdAt.asc())
      .all();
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
    const asks = async (browser: Awaited<ReturnType<typeof signUp>>) => {
      const { body } = await browser.request("/passkey-change/options", { action: "add" });
      return (body as { codeNeeded: boolean }).codeNeeded;
    };

    const elsewhere = await signUp();
    const [browser, late] = await Promise.all([signUp(elsewhere.email), signUp()]);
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
    const browser = await signUp();

    await expect(
      browser.request("/passkey-change/options", { action: "add" }),
    ).resolves.toStrictEqual({ body: { codeNeeded: true, options: null }, status: 200 });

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

  it("gives a code's first passkey to the session that entered it", async () => {
    const other = await signUp();
    const browser = await signUp(other.email);
    await browser.enterCode();

    await expect(other.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });
  });

  it("adds one more passkey for each confirmation from an existing one", async () => {
    const browser = await signUp();
    const first = makeRestoreKey();
    await browser.registerFirst(first);

    await expect(browser.confirm({ action: "add" }, first)).resolves.toMatchObject({ status: 200 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });
    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 403 });
    await expect(browser.passkeys()).resolves.toHaveLength(2);
  });

  it("lets only the session that confirmed spend the confirmation", async () => {
    const browser = await signUp();
    const first = makeRestoreKey();
    await browser.registerFirst(first);
    const other = await signUp(browser.email);

    await expect(browser.confirm({ action: "add" }, first)).resolves.toMatchObject({ status: 200 });

    await expect(other.register(makeRestoreKey())).resolves.toMatchObject({
      body: { code: "PASSKEY_CONFIRMATION_REQUIRED" },
      status: 403,
    });

    await expect(browser.register(makeRestoreKey())).resolves.toMatchObject({ status: 200 });
    await expect(browser.passkeys()).resolves.toHaveLength(2);
  });

  it("refuses a confirmation without user verification, from another person's passkey, or used twice", async () => {
    const [browser, stranger] = await Promise.all([signUp(), signUp()]);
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
    const browser = await signUp();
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

  it("changes passkeys only for a web page's own session", async () => {
    const [browser, stranger] = await Promise.all([signUp(), signUp()]);
    await browser.registerFirst(makeRestoreKey());
    const [passkey] = await browser.passkeys();
    const authorization = `Bearer ${browser.token}`;
    const refused = { body: { code: "UNAUTHORIZED" }, status: 401 };

    const change = (headers: Record<string, string>) =>
      Promise.all([
        stranger.request("/passkey/generate-register-options", undefined, headers),
        stranger.request("/passkey/delete-passkey", { id: passkey?.id }, headers),
      ]);

    await expect(change({ authorization })).resolves.toMatchObject([refused, refused]);
    await expect(change({ authorization, cookie: "" })).resolves.toMatchObject([refused, refused]);
    await expect(browser.passkeys()).resolves.toStrictEqual([passkey]);
  });

  it("asks for the emailed code in a browser an app's session was handed to", async () => {
    const [app, page] = await Promise.all([signUp(), signUp()]);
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

  it("finishes a confirmed registration only for the web page's own session", async () => {
    const browser = await signUp();
    const first = makeRestoreKey();
    await browser.registerFirst(first);
    await browser.confirm({ action: "add" }, first);
    const started = await browser.request("/passkey/generate-register-options");
    const { challenge } = started.body as { challenge: string };

    const finish = {
      response: signRegistration({ challenge, key: makeRestoreKey(), origin: ORIGIN }),
    };

    await expect(
      browser.request("/passkey/verify-registration", finish, {
        authorization: `Bearer ${browser.token}`,
      }),
    ).resolves.toMatchObject({ body: { code: "UNAUTHORIZED" }, status: 401 });

    await expect(browser.passkeys()).resolves.toHaveLength(1);

    await expect(browser.request("/passkey/verify-registration", finish)).resolves.toMatchObject({
      status: 200,
    });

    await expect(browser.passkeys()).resolves.toHaveLength(2);
  });

  it("deletes only the passkey a confirmation names", async () => {
    const browser = await signUp();
    const first = makeRestoreKey();
    await browser.registerFirst(first);
    await browser.confirm({ action: "add" }, first);
    await browser.register(makeRestoreKey());
    const [kept, deleted] = await browser.passkeys();

    if (!kept || !deleted) {
      throw new Error("Expected two passkeys");
    }

    await expect(
      browser.request("/passkey/delete-passkey", { id: deleted.id }),
    ).resolves.toMatchObject({ body: { code: "PASSKEY_CONFIRMATION_REQUIRED" }, status: 403 });

    await browser.confirm({ action: "delete", passkeyId: deleted.id }, first);

    await expect(
      browser.request("/passkey/delete-passkey", { id: kept.id }),
    ).resolves.toMatchObject({ status: 403 });

    await expect(
      browser.request("/passkey/delete-passkey", { id: deleted.id }),
    ).resolves.toMatchObject({ status: 200 });

    await expect(browser.passkeys()).resolves.toMatchObject([{ id: kept.id }]);
  });
});

describe("staff authority", () => {
  it.each([
    "/admin/set-role",
    "/admin/update-user",
    "/admin/create-user",
    "/admin/ban-user",
  ] as const)("blocks the unused authority-changing endpoint %s", async (path) => {
    const admin = await signUp();
    await found(prisma.orm.public.User.where({ id: admin.userId }).updateAll({ role: "admin" }));
    await admin.registerFirst(makeRestoreKey());
    const agent = await signUp();
    await agent.registerFirst(makeRestoreKey());
    const email = `blocked-staff-${randomUUID()}@example.test`;

    const bodies = {
      "/admin/ban-user": { banExpiresIn: -1, userId: agent.userId },
      "/admin/create-user": { email, name: "Agent", role: "admin" },
      "/admin/set-role": { role: "admin", userId: agent.userId },
      "/admin/update-user": { data: { role: "admin" }, userId: agent.userId },
    };

    const body = bodies[path];

    await expect(admin.request(path, body)).resolves.toMatchObject({ status: 403 });

    await expect(
      prisma.orm.public.User.where({ id: agent.userId }).firstOrThrow(),
    ).resolves.toMatchObject({ role: "user" });

    await expect(prisma.orm.public.User.where({ email }).first()).resolves.toBeNull();
  });

  it("refuses impersonation, which would let a session act as anyone", async () => {
    const admin = await signUp();
    const learner = await signUp();
    await found(prisma.orm.public.User.where({ id: admin.userId }).updateAll({ role: "admin" }));

    await expect(
      admin.request("/admin/impersonate-user", { userId: learner.userId }),
    ).resolves.toMatchObject({ body: { code: "STAFF_AUTHORITY_LOCKED" }, status: 403 });

    await expect(
      countRows(prisma.orm.public.Session.where({ userId: learner.userId })),
    ).resolves.toBe(1);

    await expect(admin.request("/admin/stop-impersonating", {})).resolves.not.toMatchObject({
      body: { code: "STAFF_AUTHORITY_LOCKED" },
    });
  });
});

describe("staff authority restoration", () => {
  it("cannot unban a revoked admin through a browser session", async () => {
    const admin = await signUp();
    await found(prisma.orm.public.User.where({ id: admin.userId }).updateAll({ role: "admin" }));
    await admin.registerFirst(makeRestoreKey());
    const revoked = await signUp();
    await revoked.registerFirst(makeRestoreKey());

    await found(
      prisma.orm.public.User.where({ id: revoked.userId }).updateAll({
        banReason: "Staff access revoked",
        banned: true,
        role: "admin",
      }),
    );

    await expect(
      admin.request("/admin/unban-user", { userId: revoked.userId }),
    ).resolves.toMatchObject({ body: { code: "STAFF_AUTHORITY_LOCKED" }, status: 403 });

    await expect(
      prisma.orm.public.User.where({ id: revoked.userId }).firstOrThrow(),
    ).resolves.toMatchObject({ banned: true, role: "admin" });

    await expect(revoked.passkeys()).resolves.toHaveLength(1);
  });
});
