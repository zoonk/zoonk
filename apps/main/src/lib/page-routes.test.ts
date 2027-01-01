import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { PAGE_REWRITES } from "./page-routes";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

/**
 * The page an address opens: each rule reads what the one before it left, where Next's helper stops
 * at the first. `addresses.test.ts` has the redirects, whose `has` the helper can't read.
 */
async function pageOf({
  country,
  headers,
  path,
  userAgent = CHROME,
}: {
  country?: string;
  headers?: Record<string, string>;
  path: string;
  userAgent?: string | null;
}): Promise<string> {
  return PAGE_REWRITES.reduce(async (before, rule) => {
    const url = await before;

    const response = await unstable_getResponseFromNextConfig({
      headers: {
        ...(country && { "x-vercel-ip-country": country }),
        ...(userAgent && { "user-agent": userAgent }),
        ...headers,
      },
      nextConfig: { rewrites: async () => ({ afterFiles: [], beforeFiles: [rule], fallback: [] }) },
      url,
    });

    return new URL(getRewrittenUrl(response) ?? url, "https://www.zoonk.com").pathname;
  }, Promise.resolve(path));
}

describe("prices", () => {
  it.each([
    { country: "BR", page: "/en/pricing/brl", path: "/pricing" },
    { country: "DE", page: "/en/pricing/eur", path: "/pricing" },
    { country: "BR", page: "/pt/pricing/brl", path: "/pt/pricing" },
    { country: "US", page: "/en/pricing", path: "/pricing" },
    { country: "AR", page: "/es/pricing", path: "/es/pricing" },
    { country: undefined, page: "/en/pricing", path: "/pricing" },
  ])("$path opens $page for a visitor from $country", async ({ page, ...visit }) => {
    await expect(pageOf(visit)).resolves.toBe(page);
  });
});

describe("a course page", () => {
  it.each([
    ["/b/ai/c/japanese", "/en/b/ai/c/japanese"],
    ["/b/ai/c/japanese/ch/kana/l/hiragana", "/en/b/ai/c/japanese/ch/kana/l/hiragana"],
    ["/pt/b/ai/c/biologia-pt/ch/celulas", "/pt/b/ai/c/biologia-pt/ch/celulas"],
    ["/es/b/ai/c/ingles-es-2", "/es/b/ai/c/ingles-es-2"],
    ["/pt/b/ai/c/japanese/share-card", "/pt/b/ai/c/japanese/share-card"],
    ["/pt/b/ai/c/japanese", "/pt/copy/b/ai/c/japanese"],
    ["/b/ai/c/biologia-pt", "/en/copy/b/ai/c/biologia-pt"],
    ["/de/b/ai/c/ingles-es-2", "/de/copy/b/ai/c/ingles-es-2"],
    ["/ja/b/ai/c/learn-gpt", "/ja/copy/b/ai/c/learn-gpt"],
    ["/b/ai/c/biologia-pt/ch/celulas/l/mitose", "/en/b/ai/c/biologia-pt/ch/celulas/l/mitose"],
  ])("at %s opens from %s, a copy when it isn't in the course's language", async (path, page) => {
    await expect(pageOf({ path })).resolves.toBe(page);
  });
});

describe("a chapter or a lesson", () => {
  const LESSON = "/b/ai/c/japanese/ch/kana/l/hiragana";

  it.each([
    ["GPTBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.4; +x)"],
    ["ClaudeBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0)"],
    ["ChatGPT", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0"],
    ["Meta", `${CHROME} (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/x))`],
    ["Meta's agent", `${CHROME} (compatible; meta-externalagent/1.1 (+https://x))`],
    ["a shared link", "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"],
    [
      "PetalBot",
      `${CHROME} (compatible; PetalBot;+https://webmaster.petalsearch.com/site/petalbot)`,
    ],
    [
      "Baidu",
      "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
    ],
    [
      "Bing",
      `Mozilla/5.0 AppleWebKit/537.36 (compatible; bingbot/2.0; +http://x) Chrome/116.0.0.0`,
    ],
    ["a script", "python-requests/2.32.3"],
    ["a reader with no name", null],
  ])("is the crawler's version for %s", async (_reader, userAgent) => {
    await expect(pageOf({ path: LESSON, userAgent })).resolves.toBe(`/en/crawler${LESSON}`);

    await expect(pageOf({ path: "/pt/b/ai/c/biologia-pt/ch/celulas", userAgent })).resolves.toBe(
      "/pt/crawler/b/ai/c/biologia-pt/ch/celulas",
    );
  });

  it.each([
    ["Chrome", CHROME],
    ["a Cubot phone", `Mozilla/5.0 (Linux; Android 14; CUBOT KINGKONG 9) ${CHROME}`],
    ["Googlebot", `${CHROME} (compatible; Googlebot/2.1; +http://www.google.com/bot.html)`],
    ["Googlebot by its short name", "Googlebot/2.1 (+http://www.google.com/bot.html)"],
    ["Google's other crawler", `${CHROME} (compatible; GoogleOther)`],
  ])("is the page people see for %s", async (_reader, userAgent) => {
    await expect(pageOf({ path: LESSON, userAgent })).resolves.toBe(`/en${LESSON}`);
  });
});

describe("a link that a crawler's browser opens", () => {
  it.each(["Mozilla/5.0 (compatible; GPTBot/1.4; +x)", "a-script/1.0"])(
    "gets what the router asked for, from %s",
    async (userAgent) => {
      const path = "/b/ai/c/japanese/ch/kana";

      await expect(pageOf({ headers: { rsc: "1" }, path, userAgent })).resolves.toBe(`/en${path}`);
    },
  );
});

describe("one's own page", () => {
  it.each([
    ["/page", "/en/readers/me"],
    ["/pt/page/skills/1", "/pt/readers/me/skills/1"],
    ["/page/domain", "/en/page/domain"],
    ["/pages", "/en/pages"],
  ])("opens %s from %s", async (path, page) => {
    await expect(pageOf({ path })).resolves.toBe(page);
  });
});
