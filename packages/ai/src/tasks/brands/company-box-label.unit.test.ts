import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { fillPageWords } from "./company-box-label";

const catalog = (locale: string) =>
  new URL(`../../../../learn/messages/${locale}.po`, import.meta.url);

describe("The box's label on a company page", () => {
  it.each(SUPPORTED_LOCALES)(
    "is what the screen shows, so the example finishes it (%s)",
    async (locale) => {
      const messages = await readFile(catalog(locale), "utf8");

      const label = fillPageWords({ language: locale, prompt: "{{BOX_LABEL}}" });

      expect(messages).toContain(`msgid "I want to"\nmsgstr "${label}"\n`);
    },
  );
});
