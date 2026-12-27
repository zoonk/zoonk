import { describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "./robots";

const ROBOTS = `# Halden Bikes
User-agent: *
Disallow: /account
Disallow: /*/search$
Allow: /account/help

User-agent: Otherbot
Disallow: /

Sitemap: https://halden.example/sitemap.xml`;

function allows(path: string, text = ROBOTS) {
  return isAllowed({ rules: parseRobots(text).rules, url: `https://halden.example${path}` });
}

describe(parseRobots, () => {
  it("reads the rules every reader follows and the site's maps", () => {
    expect(parseRobots(ROBOTS).sitemaps).toStrictEqual(["https://halden.example/sitemap.xml"]);

    expect(
      ["/help", "/account/orders", "/account/help/refunds"].map((path) => allows(path)),
    ).toStrictEqual([true, false, true]);
  });

  it("reads a site open to everyone but one bot", () => {
    const text = "User-agent: *\nDisallow:\n\nUser-agent: BadBot\nDisallow: /";

    expect(allows("/help", text)).toBe(true);
  });

  it("matches a pattern to the end of the address only when it says so", () => {
    expect(["/en/search", "/en/search/tips"].map((path) => allows(path))).toStrictEqual([
      false,
      true,
    ]);
  });

  it("follows the rules written for this reader instead of everyone's", () => {
    const text = "User-agent: *\nDisallow: /\n\nUser-agent: ZoonkBot\nDisallow: /drafts";

    expect(["/help", "/drafts/one"].map((path) => allows(path, text))).toStrictEqual([true, false]);
  });

  it("answers a pattern built to be slow", () => {
    const text = `User-agent: *\nDisallow: /${"*a".repeat(5000)}$`;

    expect(allows(`/${"a".repeat(4000)}`, text)).toBe(true);
  });
});
