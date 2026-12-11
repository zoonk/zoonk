import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { documentClasses, headAssets } from "./styles-built.mts";
import { outOfOrder, sheetClasses } from "./styles.mts";

const FULL = String.raw`@layer utilities{.flex{display:flex}.p-4{padding:1rem}.px-2{padding-inline:.5rem}.bg-muted,.bg-muted\/80{background:gray}@media (min-width:48rem){.md\:hidden{display:none}}}`;

describe(outOfOrder, () => {
  it("accepts a page sheet that keeps the full sheet's order, merged rules included", () => {
    const page = String.raw`@layer utilities{.flex{display:flex}.px-2{padding-inline:.5rem}.bg-muted{background:gray}@media (min-width:48rem){.md\:hidden{display:none}}}`;

    assert.deepEqual(outOfOrder({ part: page, whole: FULL }), []);
  });

  it("names a rule that comes in another order, which would let the wrong one win", () => {
    const page = "@layer utilities{.px-2{padding-inline:.5rem}.p-4{padding:1rem}}";

    assert.deepEqual(outOfOrder({ part: page, whole: FULL }), [".p-4"]);
  });

  it("names a rule the full sheet doesn't have", () => {
    const page = "@layer utilities{.flex{display:flex}.grid{display:grid}}";

    assert.deepEqual(outOfOrder({ part: page, whole: FULL }), [".grid"]);
  });

  it("names a rule moved out of its media query", () => {
    const page = String.raw`@layer utilities{.md\:hidden{display:none}}`;

    assert.deepEqual(outOfOrder({ part: page, whole: FULL }), [String.raw`.md\:hidden`]);
  });
});

describe(sheetClasses, () => {
  it("counts the classes rules style, not those named inside another rule's selector", () => {
    const css = String.raw`.group-hover\/stop\:flex:is(:where(.group\/stop):hover *){display:flex}.bar>:not([data-size],.contents){margin:0}`;

    assert.deepEqual([...sheetClasses(css)], ["group-hover/stop:flex", "bar"]);
  });
});

describe(headAssets, () => {
  const html = [
    "<html><head>",
    '<link rel="stylesheet" href="/_next/static/chunks/fonts.css" data-precedence="next"/>',
    '<link rel="preload" href="/_next/static/chunks/error.css" as="style"/>',
    '<link rel="stylesheet" media="print" href="/_next/static/chunks/print.css"/>',
    '<link data-page-styles="page" href="/_next/static/media/home.css" rel="stylesheet"/>',
    '<script>var l=d.createElement("link");l.href="/_next/static/media/globals.css";</script>',
    '<link rel="preload" href="/_next/static/media/mono.woff2" as="font"/>',
    '</head><body class="font-sans  antialiased"><link rel="stylesheet" href="/late.css"/></body></html>',
  ].join("");

  it("counts what blocks or preloads in the head, and the fonts from the HTML and the Link header", () => {
    const assets = headAssets({
      html,
      linkHeader:
        '</_next/static/media/sans.woff2>; rel=preload; as="font"; crossorigin=""; type="font/woff2"',
    });

    assert.deepEqual(assets, {
      fonts: ["/_next/static/media/sans.woff2", "/_next/static/media/mono.woff2"],
      fullSheet: "/_next/static/media/globals.css",
      pageSheet: "/_next/static/media/home.css",
      stylesheets: [
        "/_next/static/chunks/fonts.css",
        "/_next/static/chunks/error.css",
        "/_next/static/media/home.css",
      ],
    });
  });

  it("reads the classes a document draws with", () => {
    assert.deepEqual([...documentClasses(html)], ["font-sans", "antialiased"]);
  });
});
