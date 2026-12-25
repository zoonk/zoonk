import { API_URL } from "@zoonk/utils/url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getBrowserApiUrl } from "./browser-api-url";

describe("browser API routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("routes Vercel preview calls through the app's own origin", () => {
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "preview");
    vi.stubGlobal("location", { origin: "https://main-preview.vercel.app" });

    expect(getBrowserApiUrl()).toBe("https://main-preview.vercel.app");
  });

  it("keeps a company site's calls on its own domain, which the API takes no requests from", () => {
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");
    vi.stubEnv("API_ON_OWN_ORIGIN", "true");
    vi.stubGlobal("location", { origin: "https://learn.acme.test" });

    expect(getBrowserApiUrl()).toBe("https://learn.acme.test");
  });

  it.each(["production"])("keeps direct API calls in %s", (environment) => {
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", environment);
    vi.stubGlobal("location", { origin: "https://www.zoonk.com" });

    expect(getBrowserApiUrl()).toBe(API_URL);
  });
});
