// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { findSheetSources } from "./sheet-sources";

const PLANS = `
  import { type Kind } from "@/screens/kinds";
  import { prices } from "@/server/prices";
  import { Chart } from "charts/react";
  import Terms from "@/screens/terms.mdx";
  const menu = () => import("@/screens/menu");
  export function warm() { void import("@/screens/today"); }
  export function Plans() { return null; }`;

// Names no stylesheet has, so the apps that scan this folder generate nothing from them.
const TODAY = `
  const fixed = !done && "pinned!";
  export function Today() { return <p className="data-[held=checked]:tinted! padded-0!" />; }`;

const FILES = {
  "app/layout.tsx": `import { Frame } from "@/screens/frame"; export default Frame;`,
  "app/lost/page.tsx": `export default function Lost() { return null; }`,
  "app/not-found.tsx": `const Lost = lazy(() => import("@/screens/lost")); export default Lost;`,
  "app/pricing/page.tsx": `import "@/site.css"; import { Plans } from "@/screens/plans"; export default Plans;`,
  "app/today/layout.tsx": `import "@/app/utilities.css"; export default function Layout() { return null; }`,
  "app/today/page.tsx": `import { Today } from "@/screens/today"; export default Today;`,
  "app/utilities.css": `@source "./"; @source "../screens"; @source "../shared/badge.tsx"; @source "../node_modules/charts/dist/*.js";`,
  "screens/frame.tsx": `export function Frame() { return null; }`,
  "screens/kinds.ts": `export type Kind = "free";`,
  "screens/lost.tsx": `import "@/site.css"; export default function Lost() { return null; }`,
  "screens/menu.tsx": `export function Menu() { return null; }`,
  "screens/plans.tsx": PLANS,
  "screens/table.tsx": `export function Table() { return null; }`,
  "screens/terms.mdx": `import { Table } from "@/screens/table";\n\n# Terms\n\n<Table />\n`,
  "screens/today.tsx": TODAY,
  "server/prices.ts": `export const prices = [];`,
  // The one file of its folder the app scans.
  "shared/badge.tsx": `export function Badge() { return <i className="lined!" />; }`,
  "shared/crown.tsx": `export function Crown() { return <i className="gilded!" />; }`,
  "site.css": "",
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

    // Its pages' layouts and lazy code, but no types, no code the app's sheet doesn't scan and no
    // code of the next page that it only warms.
    expect(found.sources).toStrictEqual([
      "app/layout.tsx",
      "app/not-found.tsx",
      "app/pricing/page.tsx",
      "screens/frame.tsx",
      "screens/lost.tsx",
      "screens/menu.tsx",
      "screens/plans.tsx",
      "screens/table.tsx",
      "screens/terms.mdx",
    ]);

    // A package the app scans for its own classes, which a scoped page draws too.
    expect(found.unscanned).toStrictEqual(["charts"]);

    // Every important class of the app, also from screens the scoped sheet doesn't scan.
    expect(found.important).toStrictEqual([
      "!done",
      "data-[held=checked]:tinted!",
      "lined!",
      "padded-0!",
      "pinned!",
    ]);
  });
});
