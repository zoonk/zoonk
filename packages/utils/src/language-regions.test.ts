import { describe, expect, it } from "vitest";
import { isLanguageRegion, splitTargetLanguage } from "./language-regions";

describe(splitTargetLanguage, () => {
  it.each([
    ["es", "es", null],
    ["es-ES", "es", "ES"],
    ["ES-ar", "es", "AR"],
    ["es-419", "es", null],
    ["es-JP", "es", null],
    ["es-Latn-AR", "es", "AR"],
    ["en-001", "en", null],
    ["spa", "es", null],
  ])("reads %s as %s with country %s", (tag, targetLanguage, targetRegion) => {
    expect(splitTargetLanguage(tag)).toStrictEqual({ targetLanguage, targetRegion });
  });

  it.each([
    ["zh-TW", "zh-TW"],
    ["zh-Hans-CN", "zh"],
    ["sr-Latn", "sr-Latn"],
    ["pa-Arab", "pa-PK"],
    ["cmn", "zh"],
    ["ar-EG", "ar"],
  ])("keeps %s's variety as today, as %s, without a country", (tag, targetLanguage) => {
    expect(splitTargetLanguage(tag)).toStrictEqual({ targetLanguage, targetRegion: null });
  });
});

describe(isLanguageRegion, () => {
  it("takes only the language's own countries", () => {
    expect(isLanguageRegion({ language: "es", region: "AR" })).toBe(true);
    expect(isLanguageRegion({ language: "pt", region: "AR" })).toBe(false);
    expect(isLanguageRegion({ language: "ar", region: "EG" })).toBe(false);
    expect(isLanguageRegion({ language: "es-AR", region: "AR" })).toBe(false);
  });
});
