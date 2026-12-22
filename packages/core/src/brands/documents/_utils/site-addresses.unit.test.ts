import { describe, expect, it } from "vitest";
import { isLinkedPageOf, isPageOf, listNewAddresses, parseSitemap } from "./site-addresses";

const BASE = "https://halden.example/help";

describe(parseSitemap, () => {
  it("reads a page map's addresses, and tells a map of maps apart", () => {
    expect(
      parseSitemap(
        "<urlset><url><loc> https://halden.example/help?a=1&amp;b=2 </loc></url><url><loc><![CDATA[https://halden.example/help/chain]]></loc></url></urlset>",
      ),
    ).toStrictEqual({
      kind: "pages",
      urls: ["https://halden.example/help?a=1&b=2", "https://halden.example/help/chain"],
    });

    expect(
      parseSitemap(
        "<sitemapindex><sitemap><loc>https://halden.example/en.xml</loc></sitemap></sitemapindex>",
      ),
    ).toStrictEqual({ kind: "index", urls: ["https://halden.example/en.xml"] });
  });
});

describe("a map built to be slow", () => {
  it("is read at once", () => {
    const xml = `<urlset>${`<url><loc>${" ".repeat(100_000)}`.repeat(50)}</urlset>`;
    const startedAt = performance.now();

    expect(parseSitemap(xml).urls).toStrictEqual([]);
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });
});

describe(isPageOf, () => {
  it("keeps to the section it was given", () => {
    const urls = [
      "https://halden.example/help",
      "https://www.halden.example/help/chain",
      "https://halden.example/helpful",
      "https://halden.example/shop",
      "https://other.example/help",
      "https://halden.example/help/photo.png",
      "not an address",
    ];

    expect(urls.filter((url) => isPageOf({ base: BASE, url }))).toStrictEqual(urls.slice(0, 2));
  });

  it("follows no link that only sorts or filters a page", () => {
    expect(isLinkedPageOf({ base: BASE, url: `${BASE}/chain?sort=new` })).toBe(false);
  });
});

describe(listNewAddresses, () => {
  it("lists a page once, however its address is written", () => {
    expect(
      listNewAddresses({
        found: [
          `${BASE}/chain`,
          `${BASE}/chain/`,
          `${BASE}/chain?utm_source=mail`,
          `${BASE}/brakes`,
        ],
        known: ["https://www.halden.example/help/brakes"],
      }),
    ).toStrictEqual([`${BASE}/chain`]);
  });
});
