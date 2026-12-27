import { afterEach, describe, expect, it, vi } from "vitest";
import { digestSecret, seal, unseal } from "./seal";

const OTHER_SECRET = "another-login-secret";

describe(seal, () => {
  afterEach(() => vi.unstubAllEnvs());

  it("opens again, never looks the same twice and shows none of its words", () => {
    const words = "Alergia grave a amendoim 🥜";
    const sealed = [seal(words), seal(words)];

    expect(sealed.map((text) => unseal(text))).toStrictEqual([words, words]);
    expect(new Set(sealed).size).toBe(2);
    expect(sealed.join(" ")).not.toContain("Alergia");
    expect(unseal(seal(""))).toBe("");
  });

  it("refuses words someone changed, words closed with another secret and words never sealed", () => {
    const sealed = seal("Asthma");
    const [version, iv, tag] = sealed.split(".");

    expect(() => unseal([version, iv, tag, "AAAA"].join("."))).toThrow(/unable to authenticate/iu);
    expect(() => unseal("Asthma")).toThrow("This isn't something we sealed.");

    vi.stubEnv("BETTER_AUTH_SECRET", OTHER_SECRET);

    expect(() => unseal(sealed)).toThrow(/unable to authenticate/iu);
  });

  it("never falls back to the local secret where real records are", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BETTER_AUTH_SECRET", "");

    expect(() => seal("Asthma")).toThrow("BETTER_AUTH_SECRET is missing");
    expect(() => digestSecret("card")).toThrow("BETTER_AUTH_SECRET is missing");
  });

  it("finds the same number again only with our secret", () => {
    const digest = digestSecret("123.456.789-00");

    expect(digestSecret("123.456.789-00")).toBe(digest);
    expect(digestSecret("123.456.789-01")).not.toBe(digest);

    vi.stubEnv("BETTER_AUTH_SECRET", OTHER_SECRET);

    expect(digestSecret("123.456.789-00")).not.toBe(digest);
  });
});
