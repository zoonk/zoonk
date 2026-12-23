import { afterEach, describe, expect, it, vi } from "vitest";
import { digestSecret, seal, unseal } from "./seal";

const OTHER_KEY = Buffer.alloc(32, "another school key").toString("base64");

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

  it("refuses words someone changed, words closed with another key and words never sealed", () => {
    const sealed = seal("Asthma");
    const [version, iv, tag] = sealed.split(".");

    expect(() => unseal([version, iv, tag, "AAAA"].join("."))).toThrow(/unable to authenticate/iu);
    expect(() => unseal("Asthma")).toThrow("This isn't something we sealed.");

    vi.stubEnv("SCHOOLS_RECORDS_KEY", OTHER_KEY);

    expect(() => unseal(sealed)).toThrow(/unable to authenticate/iu);
  });

  it("never falls back to the local key where real records are", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("SCHOOLS_RECORDS_KEY", "");

    expect(() => seal("Asthma")).toThrow("SCHOOLS_RECORDS_KEY is missing");
    expect(() => digestSecret("card")).toThrow("SCHOOLS_RECORDS_KEY is missing");
  });

  it("finds the same number again only with our key", () => {
    const digest = digestSecret("123.456.789-00");

    expect(digestSecret("123.456.789-00")).toBe(digest);
    expect(digestSecret("123.456.789-01")).not.toBe(digest);

    vi.stubEnv("SCHOOLS_RECORDS_KEY", OTHER_KEY);

    expect(digestSecret("123.456.789-00")).not.toBe(digest);
  });
});
