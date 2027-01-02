import { describe, expect, it } from "vitest";
import { findLanguage } from "./read-language";

describe("a language as a school wrote it", () => {
  it.each([
    ["Português", "pt"],
    ["portuguese", "pt"],
    ["pt-BR", "pt"],
    ["SPA", "es"],
    ["Haitian Creole", "ht"],
    ["Tagalog", "fil"],
    ["中文", "zh"],
  ])("knows %s", (said, language) => {
    expect(findLanguage([said])).toBe(language);
  });

  // A family is never written to in Norwegian because a list says "No".
  it.each(["Spanish and English", "No", "Sí", "Non", "Other", "N/A", "-", ""])(
    "guesses nothing from %j",
    (said) => {
      expect(findLanguage([said])).toBeNull();
    },
  );
});
