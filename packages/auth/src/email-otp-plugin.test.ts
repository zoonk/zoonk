import { randomInt, randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { betterAuth } from "better-auth/minimal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getActiveSubscriptionQuery } from "./active-subscription";
import { createEmailOTPPlugin } from "./email-otp-plugin";
import { sendVerificationOTP } from "./plugins/otp";
import { baseAuthConfig, signInDatabaseHooks } from "./server";
import { reviewIdentifierStorage } from "./store-review";

/** Email delivery requires Next's request context; codes and their storage stay real. */
vi.mock("./plugins/otp", () => ({ sendVerificationOTP: vi.fn() }));

function createAuth() {
  return betterAuth({
    ...baseAuthConfig,
    baseURL: "http://localhost:3000",
    databaseHooks: signInDatabaseHooks,
    plugins: [createEmailOTPPlugin({ storeOTP: "encrypted" })],
    rateLimit: { enabled: false },
    secret: "email-otp-plugin-test-secret-with-enough-entropy",
    verification: { ...baseAuthConfig.verification, storeIdentifier: reviewIdentifierStorage() },
  });
}

const auth = createAuth();
const ALLOWED_ATTEMPTS = 3;

function createTestEmail() {
  return `email-otp-${randomUUID()}@zoonk.test`;
}

async function sendCode(email: string): Promise<string> {
  vi.mocked(sendVerificationOTP).mockClear();
  await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });

  const otp = vi.mocked(sendVerificationOTP).mock.calls[0]?.[0].otp;

  if (!otp) {
    throw new Error("No code was emailed");
  }

  return otp;
}

function signIn(email: string, otp: string) {
  return auth.api.signInEmailOTP({ body: { email, otp } });
}

function otherCode(otp: string) {
  return otp === "000000" ? "111111" : "000000";
}

describe("email sign-in codes", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("accepts the store code only for the reviewer and gives that account one active Plus plan", async () => {
    const email = createTestEmail();
    const other = email.replace("@", "+other@");
    const original = await sendCode(other);
    const code = otherCode(original);
    vi.stubEnv("STORE_REVIEW_EMAIL", email.toUpperCase());
    vi.stubEnv("STORE_REVIEW_CODE", code);
    const reviewer = createAuth().api;
    vi.mocked(sendVerificationOTP).mockClear();

    const request = () => reviewer.sendVerificationOTP({ body: { email, type: "sign-in" } });
    const enter = (otp: string) => reviewer.signInEmailOTP({ body: { email, otp } });
    await request();

    await expect(enter(otherCode(code))).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });

    const { user } = await enter(code);

    await expect(enter(code)).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });

    await request();
    await enter(code);

    expect(sendVerificationOTP).not.toHaveBeenCalled();

    await expect(
      db.query.subscriptions.findMany(
        getActiveSubscriptionQuery({ now: new Date(), userId: user.id }),
      ),
    ).resolves.toMatchObject([
      { periodEnd: null, plan: "plus", provider: "zoonk", status: "active" },
    ]);

    await reviewer.sendVerificationOTP({ body: { email: other, type: "sign-in" } });
    const emailed = vi.mocked(sendVerificationOTP).mock.calls[0]?.[0].otp;

    expect(emailed).toBe(original);

    await expect(
      reviewer.signInEmailOTP({ body: { email: other, otp: code } }),
    ).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });

    const signedIn = await reviewer.signInEmailOTP({ body: { email: other, otp: original } });

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, signedIn.user.id)),
    ).resolves.toBe(0);
  });

  it("never resends a pending store code by email after review is disabled", async () => {
    const email = createTestEmail();
    const code = String(randomInt(100_000, 1_000_000));
    vi.stubEnv("STORE_REVIEW_EMAIL", email);
    vi.stubEnv("STORE_REVIEW_CODE", code);
    await createAuth().api.sendVerificationOTP({ body: { email, type: "sign-in" } });
    vi.unstubAllEnvs();
    vi.stubEnv("STORE_REVIEW_EMAIL", email);

    await expect(signIn(email, code)).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });

    const emailed = await sendCode(email);

    await expect(signIn(email, emailed)).resolves.toMatchObject({ user: { email } });
  });

  it("emails the same code again while it's valid, so every email signs in", async () => {
    const email = createTestEmail();

    const first = await sendCode(email);
    const second = await sendCode(email);
    const third = await sendCode(email);

    expect([second, third]).toStrictEqual([first, first]);
    await expect(signIn(email, first)).resolves.toMatchObject({ user: { email } });
  });

  it("emails a new code once the last one had too many wrong tries", async () => {
    const email = createTestEmail();
    const first = await sendCode(email);

    for (let attempt = 0; attempt < ALLOWED_ATTEMPTS; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each wrong try is counted in order.
      await expect(signIn(email, otherCode(first))).rejects.toMatchObject({
        body: { code: "INVALID_OTP" },
      });
    }

    const second = await sendCode(email);

    await expect(signIn(email, second)).resolves.toMatchObject({ user: { email } });
  });

  it("keeps a resent code working for its full time when an earlier code expired unused", async () => {
    const email = createTestEmail();
    const start = Date.now();

    await db
      .insert(tables.verifications)
      .values({
        expiresAt: new Date(start - MS_PER_MINUTE),
        identifier: `sign-in-otp-${email}`,
        value: "expired-and-never-typed:0",
      });

    vi.useFakeTimers({ now: start, toFake: ["Date"] });
    const first = await sendCode(email);

    vi.setSystemTime(start + 4 * MS_PER_MINUTE);
    await sendCode(email);

    vi.setSystemTime(start + 6 * MS_PER_MINUTE);

    await expect(signIn(email, first)).resolves.toMatchObject({ user: { email } });
  });
});
