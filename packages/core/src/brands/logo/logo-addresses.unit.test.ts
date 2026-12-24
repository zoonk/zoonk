import { describe, expect, it } from "vitest";
import { readManifestIcons, readStatedLogos, toLogoAddresses } from "./logo-addresses";

const SITE = "https://fernbakery.example/";

describe(toLogoAddresses, () => {
  it.each([
    [
      "https://fernbakery.example/cdn/shop/files/icon.png?crop=center&height=32&v=17&width=32",
      "https://fernbakery.example/cdn/shop/files/icon.png?v=17",
    ],
    [
      "https://fernbakery.example/wp-content/uploads/fern-32x32.png",
      "https://fernbakery.example/wp-content/uploads/fern.png",
    ],
    [
      "https://images.squarespace-cdn.com/content/fern/favicon.ico?format=100w",
      "https://images.squarespace-cdn.com/content/fern/favicon.ico?format=500w",
    ],
  ])("asks for the picture itself before its tab-sized copy: %s", (small, whole) => {
    const addresses = toLogoAddresses([small]);

    expect(addresses[0]).toBe(whole);
    expect(addresses.at(-1)).toBe(small);
  });

  it("never takes the logo a site builder puts on a site without one", () => {
    expect(toLogoAddresses(["https://static.parastorage.com/client/pfavico.ico"])).toStrictEqual(
      [],
    );
  });
});

describe(readStatedLogos, () => {
  it("reads the company's own logo, not its parent's or a product maker's", () => {
    const html = `<script type="application/ld+json">{"@graph":[
      {"@type":"Organization","url":"https://bigfoods.example/","logo":"https://bigfoods.example/logo.png"},
      {"@type":"Product","brand":{"@type":"Brand","logo":"https://millmaker.example/logo.png"}},
      {"@type":"Bakery","logo":{"@type":"ImageObject","url":"/fern-logo.svg"}}
    ]}</script>`;

    expect(readStatedLogos({ html, url: SITE })).toStrictEqual([`${SITE}fern-logo.svg`]);
  });
});

describe(readManifestIcons, () => {
  it("lists the largest first, from where the manifest is, without the ones to recolor", () => {
    const json = JSON.stringify({
      icons: [
        { sizes: "192x192", src: "small.png" },
        { sizes: "512x512", src: "large.png" },
        { purpose: "monochrome", sizes: "512x512", src: "mono.png" },
      ],
    });

    expect(readManifestIcons({ json, url: `${SITE}app/manifest.json` })).toStrictEqual([
      `${SITE}app/large.png`,
      `${SITE}app/small.png`,
    ]);
  });
});
