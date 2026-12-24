import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { afterEach, describe, expect, it, vi } from "vitest";

async function getBuildLocales(environment: string) {
  vi.resetModules();
  vi.stubEnv("VERCEL_ENV", environment);
  const { BUILD_LOCALES } = await import("./build-locales");
  return BUILD_LOCALES;
}

describe("the languages a build draws", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["production", "preview", ""])(
    "is every one when VERCEL_ENV is %j, so no deployment or CI build leaves one out",
    async (environment) => {
      await expect(getBuildLocales(environment)).resolves.toStrictEqual(SUPPORTED_LOCALES);
    },
  );

  it("is the default one for pnpm start", async () => {
    await expect(getBuildLocales("development")).resolves.toStrictEqual([DEFAULT_LOCALE]);
  });
});
