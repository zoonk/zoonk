import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { PAGE_REWRITES } from "./page-routes";

/**
 * The page an address opens: each rule reads what the one before it left, where Next's helper stops
 * at the first. `addresses.test.ts` has the redirects, whose `has` the helper can't read.
 */
async function pageOf({ country, path }: { country?: string; path: string }): Promise<string> {
  return PAGE_REWRITES.reduce(async (before, rule) => {
    const url = await before;

    const response = await unstable_getResponseFromNextConfig({
      headers: country ? { "x-vercel-ip-country": country } : {},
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
    ["/b/ai/c/biologia-pt/ch/celulas", "/en/copy/b/ai/c/biologia-pt/ch/celulas"],
    ["/de/b/ai/c/ingles-es-2/ch/verbos/l/ser", "/de/copy/b/ai/c/ingles-es-2/ch/verbos/l/ser"],
    ["/ja/b/ai/c/learn-gpt", "/ja/copy/b/ai/c/learn-gpt"],
  ])("opens %s from %s, a copy when it isn't in the course's language", async (path, page) => {
    await expect(pageOf({ path })).resolves.toBe(page);
  });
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
