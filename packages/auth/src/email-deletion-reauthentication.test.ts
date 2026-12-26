import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmailDeletionReauthentication } from "./email-deletion-reauthentication";

const mocks = vi.hoisted(() => ({
  betterAuth: vi.fn(),
  emailOTP: vi.fn(),
  signInEmailOTP: vi.fn(),
}));

vi.mock("better-auth/minimal", () => ({ betterAuth: mocks.betterAuth }));
vi.mock("better-auth/plugins", () => ({ emailOTP: mocks.emailOTP }));
vi.mock("./plugins/otp", () => ({ sendVerificationOTP: vi.fn() }));
vi.mock("./server", () => ({ baseAuthConfig: {}, baseAuthPlugins: [] }));

const credentials = { email: "learner@example.com", otp: "123456" };

describe(createEmailDeletionReauthentication, () => {
  beforeEach(() => {
    mocks.betterAuth.mockReturnValue({ api: { signInEmailOTP: mocks.signInEmailOTP } });
    mocks.emailOTP.mockImplementation((options) => ({ id: "email-otp", options }));

    mocks.signInEmailOTP.mockResolvedValue({
      token: "fresh-email-session",
      user: { id: "user-id" },
    });
  });

  it("uses Better Auth's atomic, non-signup OTP flow", async () => {
    const reauthorize = createEmailDeletionReauthentication({
      rateLimit: { enabled: false },
      storeOTP: "plain",
    });

    await expect(reauthorize({ credentials, expectedUserId: "user-id" })).resolves.toStrictEqual({
      sessionToken: "fresh-email-session",
    });

    expect(mocks.emailOTP).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ disableSignUp: true, storeOTP: "plain" }),
    );

    expect(mocks.signInEmailOTP).toHaveBeenCalledExactlyOnceWith({ body: credentials });
  });
});
