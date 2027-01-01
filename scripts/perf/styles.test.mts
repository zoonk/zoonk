import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { headAssets } from "./styles-built.mts";
import { budgetProblems, scopedSheetProblems, sourceProblems } from "./styles.mts";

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
  it("holds a Main page in the public frame to its own sheet's size, and the app to its own", () => {
    const page = { app: "main", css: 60_000, fonts: [], where: "en.html" };
    const html = '<div data-slot="public-page"></div>';
    const over = { ...page, css: 60_001 };

    assert.deepEqual(budgetProblems({ ...page, html }), []);

    assert.match(
      budgetProblems({ ...over, html, sheets: "base.css 10000 + site.css 50001" })[0] ?? "",
      /en\.html blocks on 60001 bytes of gzipped CSS \(maximum 60000\): base\.css 10000 \+ site\.css 50001\./u,
    );

    assert.equal(budgetProblems({ ...over, where: "_not-found.html" }).length, 1);
    assert.equal(budgetProblems({ ...over, where: "en/plan-link/[planId].html" }).length, 1);

    assert.equal(
      budgetProblems({ ...over, where: "apps/main/src/components/public/public-site.css" }).length,
      1,
    );

    assert.deepEqual(budgetProblems({ ...over, html: "<main/>", where: "en/today.html" }), []);
    assert.deepEqual(budgetProblems({ ...over, where: "apps/main/src/app/utilities.css" }), []);
    assert.equal(budgetProblems({ ...page, css: 77_501, where: "en/today.html" }).length, 1);
    assert.equal(budgetProblems({ ...page, app: "admin", css: 75_001 }).length, 1);

    const lesson = { ...page, where: "en/b/acme/lessons/send-an-invoice.html" };

    assert.deepEqual(budgetProblems({ ...lesson, css: 78_500 }), []);
    assert.equal(budgetProblems({ ...lesson, css: 78_501 }).length, 1);
    assert.equal(budgetProblems({ ...lesson, css: 77_501, where: "en/b/acme.html" }).length, 1);
  });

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

const SHEETS = { fullName: "utilities.css", scopedName: "site.css" };
const FORCED = String.raw`.pr-0\! { padding-right: 0 !important }`;

const FULL = String.raw`
  @property --tw-ring { syntax: "*"; inherits: false }
  @layer utilities {
    .flex { display: flex }
    .mt-2 { margin-top: 0.5rem }
    .pr-0\! { padding-right: 0 !important }
    .\!hidden { display: none !important }
    .sm\:mt-4 { @media (width >= 40rem) { margin-top: 1rem } }
  }`;

function scopedSheet(rules: string) {
  return `.st { color: red } @layer site { ${rules} }`;
}

function countProblems(rules: string, full = FULL) {
  return scopedSheetProblems({ full, scoped: scopedSheet(rules), ...SHEETS }).length;
}

describe(scopedSheetProblems, () => {
  it("accepts a scoped sheet whose rules are some of the app's, in its order", () => {
    const rules = String.raw`.mt-2 { margin-top: 0.5rem } ${FORCED} .\!inline { display: inline !important }
      .sm\:mt-4 { @media (width >= 40rem) { margin-top: 1rem } }`;

    assert.equal(countProblems(rules), 0);
  });

  it("rejects what would draw a page differently once both sheets are loaded", () => {
    // A rule the app's sheet can't take over, a pair in the other order, and a missing important class.
    const unknown = `.mt-3 { margin-top: 0.75rem } ${FORCED}`;
    const swapped = `.mt-2 { margin-top: 0.5rem } .flex { display: flex } ${FORCED}`;

    assert.equal(countProblems(unknown), 1);
    assert.equal(countProblems(swapped), 1);
    assert.equal(countProblems(".mt-2 { margin-top: 0.5rem }"), 1);
    assert.equal(countProblems(FORCED, `${FULL} .shimmer { animation: none }`), 1);
  });
});
