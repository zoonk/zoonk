import { randomUUID } from "node:crypto";
import { createLoginState } from "@zoonk/core/auth/ott-state";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { sendVerificationOTP } from "../../../../../../../packages/auth/src/plugins/otp";
import { sendVerificationOTPAction } from "./actions";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

/** Next's `cookies` throws outside a request. */
vi.mock("../../_utils/code-email", () => ({ saveCodeEmail: async () => randomUUID() }));

vi.mock("../../../../../../../packages/auth/src/plugins/otp", () => ({
  sendVerificationOTP: vi.fn(),
}));

vi.mock("@zoonk/auth", async () => {
  const { authHarness } =
    await import("../../../../../../../packages/auth/src/_test-utils/auth-harness");

  const { baseAuthConfig, baseAuthPlugins, betterAuth } = authHarness;

  const { createEmailOTPPlugin } =
    await import("../../../../../../../packages/auth/src/email-otp-plugin");

  return {
    auth: betterAuth({
      ...baseAuthConfig,
      advanced: { ...baseAuthConfig.advanced, disableOriginCheck: false },
      plugins: [...baseAuthPlugins, createEmailOTPPlugin({ storeOTP: "encrypted" })],
      rateLimit: { enabled: true, storage: "database" },
      secret: "web-email-code-action-test-secret",
    }),
  };
});

/** A browser's Server Action post from the login page. */
function browserHeaders() {
  const bytes = randomUUID().replaceAll("-", "");

  return new Headers({
    host: "localhost:9002",
    origin: "http://localhost:9002",
    "x-forwarded-for": `14.${Number.parseInt(bytes.slice(0, 2), 16)}.${Number.parseInt(bytes.slice(2, 4), 16)}.${Number.parseInt(bytes.slice(4, 6), 16)}`,
  });
}

function callbackTo(state: string) {
  return `${MAIN_URL}/auth/callback?next=%2Fplan&state=${state}`;
}

function requestCode(email: string, redirectTo = "") {
  const formData = new FormData();
  formData.set("email", email);
  formData.set("redirectTo", redirectTo);

  return sendVerificationOTPAction({ status: "idle" }, formData);
}

describe(sendVerificationOTPAction, () => {
  it("sends codes within Better Auth's default limit and says so past it", async () => {
    vi.mocked(headers).mockResolvedValue(browserHeaders() as Awaited<ReturnType<typeof headers>>);
    const email = `web-code-${randomUUID()}@example.test`;

    await requestCode(email);
    await requestCode(email);
    await requestCode(email);

    await expect(requestCode(email)).resolves.toStrictEqual({ email, status: "rateLimited" });
    expect(sendVerificationOTP).toHaveBeenCalledTimes(3);
    expect(redirect).toHaveBeenCalledTimes(3);
  });

  it("emails no code for a login its app can't finish anymore, and offers that app's login again", async () => {
    vi.mocked(headers).mockResolvedValue(browserHeaders() as Awaited<ReturnType<typeof headers>>);

    const email = `web-code-${randomUUID()}@example.test`;

    vi.useFakeTimers({ now: Date.now() - MS_PER_HOUR, toFake: ["Date"] });
    const old = callbackTo(createLoginState());
    vi.useRealTimers();

    const expired = { newLoginUrl: `${MAIN_URL}/login?next=%2Fplan`, status: "idle" };

    await expect(requestCode(email, old)).resolves.toStrictEqual(expired);
    await expect(requestCode(email, callbackTo("a".repeat(64)))).resolves.toStrictEqual(expired);
    expect(sendVerificationOTP).not.toHaveBeenCalled();

    await requestCode(email, callbackTo(createLoginState()));

    expect(sendVerificationOTP).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledOnce();
  });

  it("asks for a valid address when Better Auth rejects one", async () => {
    vi.mocked(headers).mockResolvedValue(browserHeaders() as Awaited<ReturnType<typeof headers>>);

    await expect(requestCode("not-an-email")).resolves.toStrictEqual({
      email: "not-an-email",
      status: "invalidEmail",
    });

    expect(sendVerificationOTP).not.toHaveBeenCalled();
  });
});
