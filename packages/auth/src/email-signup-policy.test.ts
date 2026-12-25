import { randomUUID } from "node:crypto";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { betterAuth } from "better-auth/minimal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailOTPPlugin } from "./email-otp-plugin";
import { baseAuthConfig } from "./server";

/** Email delivery requires Next's request context; authentication and persistence stay real. */
vi.mock("./plugins/otp", () => ({ sendVerificationOTP: vi.fn() }));

const auth = betterAuth({
  ...baseAuthConfig,
  baseURL: "http://localhost:3000",
  plugins: [createEmailOTPPlugin({ storeOTP: "plain" })],
  rateLimit: { enabled: false },
  secret: "disposable-email-signup-policy-test-secret",
});

const testEmails: string[] = [];

function createEmail(domain: string) {
  const email = `email-policy-${randomUUID()}@${domain}`;
  testEmails.push(email);
  return email;
}

async function readOTP(email: string) {
  const { otp } = await auth.api.getVerificationOTP({ query: { email, type: "sign-in" } });

  if (!otp) {
    throw new Error("Expected a stored sign-in OTP");
  }

  return otp;
}

describe("email signup policy", () => {
  afterEach(async () => {
    await Promise.all([
      db.delete(tables.users).where(matching.users({ email: { in: [...testEmails] } })),
      db
        .delete(tables.verifications)
        .where(
          matching.verifications({
            identifier: { in: testEmails.map((email) => `sign-in-otp-${email}`) },
          }),
        ),
    ]);

    testEmails.length = 0;
  });

  it("rejects a new disposable email before storing or sending an OTP", async () => {
    const email = createEmail("mailinator.com");

    await expect(
      auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } }),
    ).rejects.toMatchObject({ body: { code: "DISPOSABLE_EMAIL_NOT_ALLOWED" }, statusCode: 400 });

    await expect(
      db.query.verifications.findFirst({ where: { identifier: `sign-in-otp-${email}` } }),
    ).resolves.toBeUndefined();
  });

  it("rejects account creation even when the disposable email already has a valid OTP", async () => {
    const email = createEmail("yopmail.com");
    const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });

    await expect(auth.api.signInEmailOTP({ body: { email, otp } })).rejects.toMatchObject({
      body: { code: "DISPOSABLE_EMAIL_NOT_ALLOWED" },
      statusCode: 400,
    });

    await expect(db.query.users.findFirst({ where: { email } })).resolves.toBeUndefined();
  });

  it("allows an existing disposable-email user to request an OTP and sign in", async () => {
    const email = createEmail("mailinator.com");

    const user = foundRow(
      await db
        .insert(tables.users)
        .values({ email, emailVerified: true, name: "Existing learner" })
        .returning(),
    );

    await expect(
      auth.api.sendVerificationOTP({ body: { email: email.toUpperCase(), type: "sign-in" } }),
    ).resolves.toStrictEqual({ success: true });

    const otp = await readOTP(email);
    const session = await auth.api.signInEmailOTP({ body: { email, otp } });

    expect(session.user.id).toBe(user.id);

    await expect(
      db.query.sessions.findFirst({ where: { token: session.token } }),
    ).resolves.toMatchObject({ userId: user.id });
  });
});
