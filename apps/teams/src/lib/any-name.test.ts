import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPO = join(import.meta.dirname, "../../../..");
const MESSAGE = /(?<refs>(?:^#.*\n)*)msgctxt "(?<id>[^"]*)"\nmsgid[^]*?\nmsgstr "(?<words>.*)"/gmu;

/**
 * Right before a name nobody knows yet, these would have to change with it: "na Padaria" and "no Mercado", "de Rosa"
 * and "d'Anne".
 */
const BENDS = {
  fr: /(?:^|\s)(?:de|du|le|la|que|au)\s\{(?:company|name|need|team)\}|’\{/iu,
  pt: /(?:^|\s)(?:ao?|à|em|n[ao]|d[ao]|o|pel[ao])\s\{(?:company|need|team)\}|(?:^|\s)de\s\{(?:company|team)\}/iu,
} as const;

function readOurs(app: string, locale: keyof typeof BENDS) {
  const catalog = readFileSync(join(REPO, "apps", app, "messages", `${locale}.po`), "utf8");

  return [...catalog.matchAll(MESSAGE)].flatMap(({ groups }) => {
    const { id = "", refs = "", words = "" } = groups ?? {};

    const isOurs =
      app === "teams" || (refs.includes("lib/teams/") && !refs.includes("lib/brands/"));

    return isOurs ? [`${id}: ${words}`] : [];
  });
}

describe("a sentence with a name in it", () => {
  it.each(["fr", "pt"] as const)("reads right for any company, team or person, in %s", (locale) => {
    const sentences = [...readOurs("teams", locale), ...readOurs("api", locale)];

    expect(sentences.length).toBeGreaterThan(1000);
    expect(sentences.filter((sentence) => BENDS[locale].test(sentence))).toStrictEqual([]);
  });
});
