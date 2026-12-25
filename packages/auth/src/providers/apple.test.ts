import { type AppleProfile } from "better-auth/social-providers";
import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("Apple provider profile mapping", () => {
  beforeEach(async () => {
    const { privateKey } = await generateKeyPair("ES256", { extractable: true });
    vi.stubEnv("APPLE_APP_BUNDLE_IDENTIFIER", "com.zoonk.dev");
    vi.stubEnv("APPLE_CLIENT_ID", "com.zoonk.web");
    vi.stubEnv("APPLE_KEY_ID", "apple-key-id");
    vi.stubEnv("APPLE_PRIVATE_KEY", await exportPKCS8(privateKey));
    vi.stubEnv("APPLE_TEAM_ID", "apple-team-id");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses Apple's stable subject when a repeat sign-in omits the email claim", async () => {
    const { appleProvider } = await import("./apple");
    const provider = appleProvider.apple;

    expect(provider).toBeDefined();

    const profile = { sub: "stable-apple-subject" } as AppleProfile;
    const mappedUser = provider?.mapProfileToUser(profile);

    expect(mappedUser).toStrictEqual({ email: "stable-apple-subject@apple.placeholder.local" });
  });
});
