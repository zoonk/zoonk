import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { headAssets } from "./styles-built.mts";
import { budgetProblems, sourceProblems } from "./styles.mts";

describe(headAssets, () => {
  it("counts a resource once across the document and HTTP preload hints", () => {
    const html = [
      "<html><head>",
      '<link rel="stylesheet" href="/app.css" data-precedence="next"/>',
      '<link rel="preload" href="/error.css" as="style"/>',
      '<link rel="stylesheet" media="print" href="/print.css"/>',
      '<link rel="preload" href="/text.woff2" as="font"/>',
      '<style data-precedence="next">.title{color:red}</style>',
      '</head><body><link rel="stylesheet" href="/late.css"/></body></html>',
    ].join("");

    const linkHeader =
      '</text.woff2>; rel=preload; as="font", </mono.woff2>; rel=preload; as=font, </app.css>; rel=preload; as=style';

    assert.deepEqual(headAssets({ html, linkHeader }), {
      fonts: ["/text.woff2", "/mono.woff2"],
      inline: ".title{color:red}",
      styles: ["/app.css", "/error.css"],
    });
  });
});

describe(budgetProblems, () => {
  it("rejects extra font preloads even if both files are small", () => {
    assert.equal(
      budgetProblems({ app: "example", css: 25_000, fonts: [9000, 9000], where: "home" }).length,
      1,
    );
  });

  it("reports both an oversized stylesheet and an oversized font", () => {
    assert.equal(
      budgetProblems({ app: "example", css: 70_000, fonts: [41_000], where: "home" }).length,
      2,
    );
  });
});

describe(sourceProblems, () => {
  it("requires a new app to scan its own code and rejects a scan of another app", () => {
    const where = "apps/example/src/app/globals.css";
    const text = '@source "../"; @source "../../../../packages/ui/src";';
    assert.deepEqual(sourceProblems({ entry: true, text, where }), []);

    assert.equal(
      sourceProblems({ entry: true, text: '@source "../../../../packages/ui/src";', where }).length,
      1,
    );

    assert.equal(
      sourceProblems({ entry: false, text: '@source "../../../main/src";', where }).length,
      1,
    );
  });
});
