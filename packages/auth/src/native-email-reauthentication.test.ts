import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { betterAuth } from "better-auth/minimal";
import { bearer } from "better-auth/plugins";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BETTER_AUTH_BASE_PATH } from "./config";
import { createEmailOTPPlugin } from "./email-otp-plugin";
import { guestPlugin } from "./plugins/guest";
import { sendVerificationOTP } from "./plugins/otp";
import { baseAuthConfig, baseAuthPlugins } from "./server";

/** Email delivery requires Next's request context. */
vi.mock("./plugins/otp", () => ({ sendVerificationOTP: vi.fn() }));

const BASE_URL = "http://localhost:3000";

const auth = betterAuth({
  ...baseAuthConfig,
  /** Better Auth's test mode otherwise disables origin checks in this test. */
  advanced: { ...baseAuthConfig.advanced, disableOriginCheck: false },
  baseURL: BASE_URL,
  plugins: [
    ...baseAuthPlugins,
    createEmailOTPPlugin({ storeOTP: "encrypted" }),
    bearer(),
    guestPlugin(),
  ],
  rateLimit: { enabled: false },
  secret: "native-email-reauthentication-test-secret",
});

async function learner() {
  const token = randomUUID();

  const user = await db
    .insert(tables.users)
    .values({
      email: `native-reauthentication-${randomUUID()}@example.test`,
      emailVerified: true,
      name: "Native Learner",
    })
    .returning()
    .then(foundRow);

  await db
    .insert(tables.sessions)
    .values({ expiresAt: new Date(Date.now() + MS_PER_DAY), token, userId: user.id });

  return { ...user, token };
}

describe("native email reauthentication", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("E2E_TESTING", "false");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["missing", "untrusted"])(
    "keeps browser origin checks for an authenticated send with a %s origin",
    async (kind) => {
      const user = await learner();

      const headers = new Headers({
        authorization: `Bearer ${user.token}`,
        "content-type": "application/json",
        "sec-fetch-mode": "cors",
      });

      if (kind === "untrusted") {
        headers.set("origin", "http://untrusted.test");
      }

      const response = await auth.handler(
        new Request(`${BASE_URL}${BETTER_AUTH_BASE_PATH}/email-otp/send-verification-otp`, {
          body: JSON.stringify({ email: user.email, type: "sign-in" }),
          headers,
          method: "POST",
        }),
      );

      expect(response.status).toBe(403);
      expect(sendVerificationOTP).not.toHaveBeenCalled();
    },
  );
});
