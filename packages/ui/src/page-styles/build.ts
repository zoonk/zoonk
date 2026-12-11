import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { compileSheets } from "./compile.ts";
import { importGraph, reachableSources } from "./graph.ts";
import { type Marker, findMarkers, toPosix } from "./markers.ts";

export { findMarkers } from "./markers.ts";

/** Where a production build writes each marked page's stylesheet and the manifest the server reads. */
export const PAGE_STYLES_DIR = ".page-styles";

const NAME_HASH_LENGTH = 8;

/** The folders a sheet's `@source` lines scan. */
function sourceRoots(sheet: string) {
  const text = readFileSync(sheet, "utf8");
  const sources = [...text.matchAll(/@source\s+"(?<path>[^"]+)"/gu)];
  return sources.map((match) => resolve(dirname(sheet), match.groups?.path ?? ""));
}

/** The workspace files each marked page or layout can render, among those the full sheet scans, as absolute paths. */
export async function planPageStyles({
  appRoot,
  fullSheet,
  markers,
}: {
  appRoot: string;
  fullSheet: string;
  markers: Marker[];
}) {
  const appDir = join(appRoot, "src", "app");
  const entryOf = (routeFile: string) => toPosix(relative(appRoot, join(appDir, routeFile)));
  const routeFiles = new Set(markers.flatMap((marker) => marker.routeFiles));
  const entries = [...routeFiles].map((file) => entryOf(file));
  const metafile = await importGraph({ appRoot, entries });
  const roots = sourceRoots(join(appRoot, fullSheet));
  const texts = new Map<string, string>();

  return markers.map((marker) => {
    const sources = marker.routeFiles.flatMap((routeFile) =>
      reachableSources({ appRoot, entry: entryOf(routeFile), metafile, roots, texts }),
    );

    return { file: marker.file, sources: [...new Set(sources)].toSorted() };
  });
}

/** A stylesheet with the app's theme and only these files' classes, so its rules come in the full sheet's order. */
export function sheetEntry({
  from,
  sources,
  theme,
}: {
  from: string;
  sources: string[];
  theme: string;
}) {
  const lines = sources.map((file) => `@source "${toPosix(relative(from, file))}";`);
  return [`@import "${toPosix(relative(from, theme))}";`, "", ...lines, ""].join("\n");
}

function sheetName(file: string) {
  const readable = file
    .replace(/\/(?:page|layout)\.tsx$/u, "")
    .replaceAll(/[^a-z0-9]+/giu, "-")
    .replaceAll(/^-|-$/gu, "");

  const hash = createHash("sha256").update(file).digest("hex").slice(0, NAME_HASH_LENGTH);
  return `${readable || "root"}-${hash}.css`;
}

type PageStylesOptions = {
  /** The app's folder, holding `next.config.ts`. */
  appRoot: string;
  /** The stylesheet every screen of the app uses, with the theme and every source. */
  fullSheet: string;
  /** The same stylesheet without its sources: each page's sheet starts from it. */
  theme: string;
};

/**
 * Writes one stylesheet per `<PageStyles>` marker, holding only the classes its route files can
 * render, and a manifest the server reads to link it. Runs in a production build; `next dev` keeps
 * the full sheet.
 */
export async function writePageStyles({ appRoot, fullSheet, theme }: PageStylesOptions) {
  const outDir = join(appRoot, PAGE_STYLES_DIR);
  const markers = findMarkers(join(appRoot, "src", "app"));
  const pages = markers.filter((marker) => !marker.root);
  const plans = await planPageStyles({ appRoot, fullSheet, markers: pages });

  const entriesDir = join(outDir, "entries");
  rmSync(outDir, { force: true, recursive: true });
  mkdirSync(entriesDir, { recursive: true });

  const sheets = plans.map((plan) => {
    const name = sheetName(plan.file);

    const source = sheetEntry({
      from: entriesDir,
      sources: plan.sources,
      theme: join(appRoot, theme),
    });

    writeFileSync(join(entriesDir, name), source);
    return { entry: join(entriesDir, name), file: plan.file, name, out: join(outDir, name) };
  });

  // Compiled here, a core each, rather than by the bundler one sheet at a time: the bundler then
  // only copies them, so a change to a shared component doesn't recompile a hundred sheets in turn.
  await compileSheets({ appRoot, sheets });

  const fullImport = toPosix(relative(outDir, join(appRoot, fullSheet)));
  const roots = markers.filter((marker) => marker.root);

  const manifest = [
    `import fullSheet from "${fullImport}?url";`,
    ...sheets.map((sheet, index) => `import sheet${index} from "./${sheet.name}?url";`),
    "",
    "export const FULL_SHEET = fullSheet;",
    "export const PAGE_SHEETS = {",
    ...roots.map((marker) => `  ${JSON.stringify(marker.file)}: fullSheet,`),
    ...sheets.map((sheet, index) => `  ${JSON.stringify(sheet.file)}: sheet${index},`),
    "};",
    "",
  ];

  writeFileSync(join(outDir, "manifest.js"), manifest.join("\n"));
  return sheets;
}

/**
 * Aliases for an app that renders `PageStylesRoot`: `next dev` links every screen's sheet the usual
 * way, through `import "#dev-styles"` in the root layout, and a build links the sheets
 * `writePageStyles` made.
 */
export function pageStylesAliases({ dev, fullSheet }: { dev: boolean; fullSheet: string }) {
  const empty = "@zoonk/ui/page-styles/empty";

  return {
    "#dev-styles": dev ? fullSheet : empty,
    "#page-styles": dev ? empty : `./${PAGE_STYLES_DIR}/manifest.js`,
  };
}
