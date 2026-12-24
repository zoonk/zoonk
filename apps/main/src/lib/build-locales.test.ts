import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { afterEach, describe, expect, it, vi } from "vitest";

async function getBuildLocales(environment: Record<string, string>) {
  vi.resetModules();
  Object.entries(environment).forEach(([name, value]) => vi.stubEnv(name, value));
  const { BUILD_LOCALES } = await import("./build-locales");
  return BUILD_LOCALES;
}

describe("the languages a build draws", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    { E2E_TESTING: "", VERCEL_ENV: "production" },
    { E2E_TESTING: "", VERCEL_ENV: "preview" },
    { E2E_TESTING: "", VERCEL_ENV: "" },
    { E2E_TESTING: "true", VERCEL_ENV: "development" },
  ])(
    "is every one with VERCEL_ENV=$VERCEL_ENV and E2E_TESTING=$E2E_TESTING, so no deployment leaves one out",
    async (environment) => {
      await expect(getBuildLocales(environment)).resolves.toStrictEqual(SUPPORTED_LOCALES);
    },
  );

  it("is the default one for pnpm start", async () => {
    await expect(
      getBuildLocales({ E2E_TESTING: "", VERCEL_ENV: "development" }),
    ).resolves.toStrictEqual([DEFAULT_LOCALE]);
  });
});
