import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAllowedHosts,
  getAppProtocol,
  getBaseUrl,
  getDevelopmentTrustedOrigins,
  isCorsAllowedOrigin,
} from "./origin";

describe(getBaseUrl, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns https URL when NEXT_PUBLIC_APP_DOMAIN is set", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_DOMAIN", "api.zoonk.com");

    expect(getBaseUrl()).toBe("https://api.zoonk.com");
  });

  it("ignores the Portless URL outside local development", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_DOMAIN", "api.zoonk.com");
    vi.stubEnv("PORTLESS_URL", "http://api.zoonk.localhost:1355");

    expect(getBaseUrl()).toBe("https://api.zoonk.com");
  });

  it("prioritizes NEXT_PUBLIC_APP_DOMAIN over VERCEL_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_DOMAIN", "api.zoonk.dev");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_URL", "zoonk-abc123.vercel.app");

    expect(getBaseUrl()).toBe("https://api.zoonk.dev");
  });

  it("falls back to VERCEL_URL in preview when NEXT_PUBLIC_APP_DOMAIN is not set", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_DOMAIN", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_URL", "zoonk-abc123.vercel.app");

    expect(getBaseUrl()).toBe("https://zoonk-abc123.vercel.app");
  });

  it("throws in a deployment without NEXT_PUBLIC_APP_DOMAIN or VERCEL_URL", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_DOMAIN", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("VERCEL_URL", "");

    expect(() => getBaseUrl()).toThrow("NEXT_PUBLIC_APP_DOMAIN environment variable is not set");
  });
});

describe(getAppProtocol, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["development", "http://api.zoonk.localhost:1355", "http"],
    ["production", "http://api.zoonk.localhost:1355", "https"],
  ])("uses the correct protocol in %s with Portless URL %s", (environment, url, expected) => {
    vi.stubEnv("VERCEL_ENV", environment);
    vi.stubEnv("PORTLESS_URL", url);

    expect(getAppProtocol()).toBe(expected);
  });
});

describe(getAllowedHosts, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("trusts our sites but never customer domains with credentials", () => {
    expect(getAllowedHosts()).toContain("*.zoonk.app");
    expect(isCorsAllowedOrigin("https://cedar.zoonk.app")).toBe(true);
    expect(isCorsAllowedOrigin("https://learn.cedar.example")).toBe(false);
    expect(isCorsAllowedOrigin("https://cedar.zoonk.app.example")).toBe(false);
  });

  it.each(["preview", "production"])("excludes localhost:* in Vercel %s", (environment) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", environment);
    vi.stubEnv("E2E_TESTING", "false");

    expect(getAllowedHosts()).not.toStrictEqual(
      expect.arrayContaining(["localhost:*", "*.localhost", "*.localhost:*"]),
    );
  });

  it("excludes *-zoonk.vercel.app in Vercel production", () => {
    vi.stubEnv("VERCEL_ENV", "production");

    expect(getAllowedHosts()).not.toContain("*-zoonk.vercel.app");
  });
});

describe(getDevelopmentTrustedOrigins, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not trust local origins in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");

    expect(getDevelopmentTrustedOrigins()).toStrictEqual([]);
  });
});

describe(isCorsAllowedOrigin, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("zoonk domains", () => {
    it("allows https://zoonk.com", () => {
      expect(isCorsAllowedOrigin("https://zoonk.com")).toBe(true);
    });

    it("allows subdomains of zoonk.com", () => {
      expect(isCorsAllowedOrigin("https://api.zoonk.com")).toBe(true);
      expect(isCorsAllowedOrigin("https://www.zoonk.com")).toBe(true);
      expect(isCorsAllowedOrigin("https://app.zoonk.com")).toBe(true);
    });

    it("rejects non-zoonk domains", () => {
      expect(isCorsAllowedOrigin("https://evil.com")).toBe(false);
      expect(isCorsAllowedOrigin("https://notzoonk.com")).toBe(false);
      expect(isCorsAllowedOrigin("https://zoonk.com.evil.com")).toBe(false);
    });

    it("rejects http for zoonk domains", () => {
      expect(isCorsAllowedOrigin("http://zoonk.com")).toBe(false);
      expect(isCorsAllowedOrigin("http://api.zoonk.com")).toBe(false);
    });
  });

  describe("localhost", () => {
    it("rejects invalid port values", () => {
      expect(isCorsAllowedOrigin("http://localhost:")).toBe(false);
      expect(isCorsAllowedOrigin("http://localhost:abc")).toBe(false);
      expect(isCorsAllowedOrigin("http://localhost:3000/path")).toBe(false);
      expect(isCorsAllowedOrigin("http://localhost:3000@evil.com")).toBe(false);
    });

    it.each(["preview", "production"])("rejects localhost in Vercel %s", (environment) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("VERCEL_ENV", environment);
      vi.stubEnv("E2E_TESTING", "false");

      expect(isCorsAllowedOrigin("http://localhost:3000")).toBe(false);
    });
  });

  describe("Portless hosts", () => {
    it("rejects malformed origins that resemble Portless hosts", () => {
      expect(isCorsAllowedOrigin("http://main.zoonk.localhost.evil.com:1355")).toBe(false);
      expect(isCorsAllowedOrigin("http://main.zoonk.localhost:1355/path")).toBe(false);
      expect(isCorsAllowedOrigin("http://user@main.zoonk.localhost:1355")).toBe(false);
    });

    it.each(["preview", "production"])(
      "rejects named localhost and LAN origins in Vercel %s",
      (environment) => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("VERCEL_ENV", environment);
        vi.stubEnv("E2E_TESTING", "false");

        expect(isCorsAllowedOrigin("http://main.zoonk.localhost:1355")).toBe(false);
        expect(isCorsAllowedOrigin("http://main.zoonk.device.local:1355")).toBe(false);
      },
    );
  });

  describe("vercel previews", () => {
    it("rejects vercel apps that don't end with -zoonk", () => {
      expect(isCorsAllowedOrigin("https://other-project.vercel.app")).toBe(false);
      expect(isCorsAllowedOrigin("https://zoonk.vercel.app")).toBe(false);
    });

    it("rejects http vercel preview deployments", () => {
      expect(isCorsAllowedOrigin("http://my-branch-zoonk.vercel.app")).toBe(false);
    });

    it("rejects vercel preview deployments in production", () => {
      vi.stubEnv("VERCEL_ENV", "production");

      expect(isCorsAllowedOrigin("https://my-branch-zoonk.vercel.app")).toBe(false);
    });
  });

  describe("rejected origins", () => {
    it("rejects domains that look similar but are not zoonk", () => {
      expect(isCorsAllowedOrigin("https://fakezoonk.com")).toBe(false);
      expect(isCorsAllowedOrigin("https://zoonk-fake.com")).toBe(false);
      expect(isCorsAllowedOrigin("https://user@zoonk.com")).toBe(false);
    });
  });
});
