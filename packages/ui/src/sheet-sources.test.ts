// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { findSheetSources } from "./sheet-sources";

const PLANS = `
  import { type Kind } from "@/kinds";
  import { Chart } from "charts/react";
  const menu = () => import("@/menu");
  export function warm() { void import("@/today"); }
  export function Plans() { return null; }`;

const TODAY = `
  const fixed = !done && "absolute!";
  export function Today() { return <p className="data-[held=checked]:bg-primary! pr-0!" />; }`;

const FILES = {
  "app/layout.tsx": `import { Frame } from "@/frame"; export default Frame;`,
  "app/lost/page.tsx": `export default function Lost() { return null; }`,
  "app/not-found.tsx": `const Lost = lazy(() => import("@/lost")); export default Lost;`,
  "app/pricing/page.tsx": `import "@/site.css"; import { Plans } from "@/plans"; export default Plans;`,
  "app/today/layout.tsx": `import "@/app/utilities.css"; export default function Layout() { return null; }`,
  "app/today/page.tsx": `import { Today } from "@/today"; export default Today;`,
  "app/utilities.css": `@source "../"; @source "../node_modules/charts/dist/*.js";`,
  "frame.tsx": `export function Frame() { return null; }`,
  "kinds.ts": `export type Kind = "free";`,
  "lost.tsx": `import "@/site.css"; export default function Lost() { return <p className="mt-2" />; }`,
  "menu.tsx": `export function Menu() { return null; }`,
  "plans.tsx": PLANS,
  "site.css": "",
  "today.tsx": TODAY,
};

function findInFixture() {
  const source = realpathSync(mkdtempSync(join(tmpdir(), "sheet-sources-")));

  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(source, name)), { recursive: true });
    writeFileSync(join(source, name), text);
  }

  const found = findSheetSources({
    app: join(source, "app"),
    full: join(source, "app/utilities.css"),
    sheet: join(source, "site.css"),
  });

  return { ...found, sources: found.sources.map((file) => relative(source, file)) };
}

describe(findSheetSources, () => {
  it("scans what a scoped sheet's pages can draw and leaves no page without utilities", () => {
    const found = findInFixture();

    expect(found.scoped).toStrictEqual(["not-found.tsx", "pricing/page.tsx"]);
    expect(found.unstyled).toStrictEqual(["lost/page.tsx"]);

    // Its pages' layouts and lazy code, but neither types nor the next page's code it only warms.
    expect(found.sources).toStrictEqual([
      "app/layout.tsx",
      "app/not-found.tsx",
      "app/pricing/page.tsx",
      "frame.tsx",
      "lost.tsx",
      "menu.tsx",
      "plans.tsx",
    ]);

    // A package the app scans for its own classes, which a scoped page draws too.
    expect(found.unscanned).toStrictEqual(["charts"]);

    // Every important class of the app, also from screens the scoped sheet doesn't scan.
    expect(found.important).toStrictEqual([
      "!done",
      "absolute!",
      "data-[held=checked]:bg-primary!",
      "pr-0!",
    ]);
  });
});
