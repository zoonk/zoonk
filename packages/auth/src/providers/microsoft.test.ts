import { afterEach, describe, expect, it, vi } from "vitest";

/** The provider is there only with its two settings, so each test loads it with them. */
async function loadProvider() {
  vi.stubEnv("MICROSOFT_CLIENT_ID", "an-id");
  vi.stubEnv("MICROSOFT_CLIENT_SECRET", "a-secret");
  vi.resetModules();
  const { microsoftProvider } = await import("./microsoft");

  if (!microsoftProvider.microsoft) {
    throw new Error("Microsoft is configured here");
  }

  return microsoftProvider.microsoft;
}

/** Only what's read here: Microsoft sends dozens more. */
type Profile = { email?: string; verified_primary_email?: string[] };

async function signIn(profile: Profile) {
  const { mapProfileToUser } = await loadProvider();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The rest isn't read.
  return mapProfileToUser(profile as Parameters<typeof mapProfileToUser>[0]);
}

describe("signing in with Microsoft", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("isn't offered until it's configured", async () => {
    vi.stubEnv("MICROSOFT_CLIENT_ID", "");
    vi.resetModules();
    const { hasMicrosoft, microsoftProvider } = await import("./microsoft");

    expect(hasMicrosoft).toBe(false);
    expect(microsoftProvider).toStrictEqual({});
  });

  it("takes an address Microsoft checked", async () => {
    const email = "grace@riverbend.example";

    await expect(signIn({ email, verified_primary_email: [email] })).resolves.toStrictEqual({});
  });

  it.each<Profile>([
    { email: "victim@example.com" },
    { email: "victim@example.com", verified_primary_email: ["other@example.com"] },
    { verified_primary_email: ["victim@example.com"] },
  ])("refuses one that only an organization wrote: %o", async (profile) => {
    await expect(signIn(profile)).rejects.toThrow("hasn't checked");
  });
});
