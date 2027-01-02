import { globSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { parseSync } from "oxc-parser";
import { ResolverFactory } from "oxc-resolver";

const MARKUP = "{*.{jsx,tsx,mdx},src/**/*.{jsx,tsx,mdx}}";
const MDX_IMPORT = /^(?:import|export)\s[^"';]*?["'](?<path>[^"'\n]+)["'];?$/gmu;
const CODE = "**/*.{js,jsx,mjs,ts,tsx,mts,mdx}";
const SCANNED = /\.(?:[cm]?[jt]sx?|mdx)$/u;
const SEGMENT_FILES = ["layout", "template", "loading", "error", "not-found"];
const DOCUMENTS = ["page", "not-found", "global-not-found", "global-error"];
const NEGATED = /(?<=["'`\s])![a-z][a-z\d-]*(?=["'`\s])/gu;
const FORCED = /(?<=["'`\s])[a-z@*[][^\s"'`{}\\,]*[\w\])%]!(?=["'`\s])/gu;
const PACKAGE = /^(?:@[^/]+\/)?[^/]+/u;
const INSTALLED = /node_modules\/(?<name>(?:@[^/]+\/)?[^/]+)\//u;

type Imports = { always: string[]; lazy: string[]; packages: string[] };

type AstNode = { [key: string]: unknown; operator?: string; start?: number; type?: string };

function isNode(value: unknown): value is AstNode {
  return typeof value === "object" && value !== null;
}

/** Where a file loads code only to have it ready (`void preload(() => import(...))`), which draws nothing. */
function findWarmedImports(node: unknown, warmed: boolean, found: Set<number>) {
  if (Array.isArray(node)) {
    node.forEach((child) => findWarmedImports(child, warmed, found));
    return;
  }

  if (!isNode(node)) {
    return;
  }

  if (node.type === "ImportExpression" && warmed && typeof node.start === "number") {
    found.add(node.start);
  }

  const inside = warmed || (node.type === "UnaryExpression" && node.operator === "void");
  Object.values(node).forEach((child) => findWarmedImports(child, inside, found));
}

function readImports(file: string) {
  const text = readFileSync(file, "utf8");

  if (file.endsWith(".mdx")) {
    const always = [...text.matchAll(MDX_IMPORT)].flatMap((match) => match.groups?.path ?? []);
    return { always, lazy: [] };
  }

  const parsed = parseSync(file, text);
  const { module } = parsed;

  const imported = module.staticImports
    .filter(({ entries }) => entries.length === 0 || entries.some((entry) => !entry.isType))
    .map(({ moduleRequest }) => moduleRequest.value);

  const exported = module.staticExports.flatMap(({ entries }) =>
    entries.flatMap((entry) =>
      entry.moduleRequest && !entry.isType ? [entry.moduleRequest.value] : [],
    ),
  );

  const warmed = new Set<number>();

  if (module.dynamicImports.length > 0 && text.includes("void ")) {
    findWarmedImports(parsed.program, false, warmed);
  }

  const lazy = module.dynamicImports.flatMap(({ moduleRequest, start }) => {
    const specifier = /^["'`](?<path>[^"'`$]+)["'`]$/u.exec(
      text.slice(moduleRequest.start, moduleRequest.end),
    )?.groups?.path;

    return specifier && !warmed.has(start) ? [specifier] : [];
  });

  return { always: [...imported, ...exported], lazy };
}

function createGraph(source: string) {
  const resolver = new ResolverFactory({
    alias: { "@": [source] },
    conditionNames: ["import", "default"],
    extensions: [".tsx", ".ts", ".mts", ".js", ".jsx", ".mjs", ".mdx", ".css", ".json"],
  });

  const known = new Map<string, Imports>();

  function resolve(file: string, specifier: string) {
    const { path } = resolver.sync(dirname(file), specifier);
    return path && !path.includes(`${sep}node_modules${sep}`) ? path : null;
  }

  function importsOf(file: string): Imports {
    const cached = known.get(file);

    if (cached) {
      return cached;
    }

    const read = SCANNED.test(file) ? readImports(file) : { always: [], lazy: [] };
    const files = (specifiers: string[]) => specifiers.flatMap((item) => resolve(file, item) ?? []);

    const imports = {
      always: files(read.always),
      lazy: files(read.lazy),
      packages: [...read.always, ...read.lazy]
        .filter((item) => !/^[.@]\/|^\.\.\//u.test(item) && !resolve(file, item))
        .flatMap((item) => PACKAGE.exec(item)?.[0] ?? []),
    };

    known.set(file, imports);
    return imports;
  }

  function reach(from: string[], { lazy }: { lazy: boolean }) {
    const seen = new Set<string>();
    const queue = [...from];

    for (let file = queue.pop(); file; file = queue.pop()) {
      if (!seen.has(file)) {
        seen.add(file);
        const imports = importsOf(file);
        queue.push(...imports.always, ...(lazy ? imports.lazy : []));
      }
    }

    return seen;
  }

  /** The sheets a sheet imports, itself included. */
  function sheetsOf(sheet: string): string[] {
    const imported = [...readFileSync(sheet, "utf8").matchAll(/@import\s+"(?<path>[^"]+)"/gu)]
      .flatMap((match) => resolve(sheet, match.groups?.path ?? "") ?? [])
      .filter((path) => path.endsWith(".css"));

    return [sheet, ...imported.flatMap((path) => sheetsOf(path))];
  }

  return { importsOf, reach, sheetsOf };
}

function isNamed(file: string, names: string[]) {
  return names.includes(basename(file).split(".")[0] ?? "");
}

/** A document and what Next.js draws around it: the layouts, templates and boundaries of every folder above it. */
function documentChains(app: string) {
  const files = globSync("**/*.{js,jsx,ts,tsx,mdx}", { cwd: app });
  const around = files.filter((file) => isNamed(file, SEGMENT_FILES));

  return files
    .filter((file) => isNamed(file, DOCUMENTS))
    .map((document) => {
      const above = around.filter((file) => {
        const folder = dirname(file);
        return folder === "." || `${dirname(document)}${sep}`.startsWith(`${folder}${sep}`);
      });

      return { chain: [document, ...above].map((file) => join(app, file)), document };
    });
}

function isInside(file: string, folder: string) {
  return !relative(folder, file).startsWith("..");
}

function isBalanced(word: string) {
  const count = (mark: string) => word.split(mark).length;
  return count("[") === count("]") && count("(") === count(")");
}

/** What a sheet scans, from its own `@source` lines: `files` of our code and installed `packages`. */
function readScans(sheets: string[]) {
  const paths = sheets.flatMap((sheet) =>
    [...readFileSync(sheet, "utf8").matchAll(/@source\s+"(?<path>[^"]+)"/gu)].map((match) =>
      join(dirname(sheet), match.groups?.path ?? ""),
    ),
  );

  return {
    files: new Set(
      paths
        .filter((path) => !INSTALLED.test(path))
        .flatMap((path) =>
          SCANNED.test(path)
            ? [path]
            : globSync(CODE, { cwd: path }).map((file) => join(path, file)),
        ),
    ),
    packages: new Set(paths.flatMap((path) => INSTALLED.exec(path)?.groups?.name ?? [])),
  };
}

/**
 * Every class marked important (`x!`) in the app's code, and every `!x` Tailwind reads as one. A
 * layer's important declarations beat a later layer's, so `sheet` generates all of them: with only
 * its own, one of them would beat another screen's important utility once both sheets are loaded.
 */
function findImportantClasses(files: Iterable<string>) {
  const classes = new Set<string>();

  for (const file of files) {
    const text = readText(file);

    for (const [word] of [...text.matchAll(NEGATED), ...text.matchAll(FORCED)]) {
      if (isBalanced(word)) {
        classes.add(word);
      }
    }
  }

  return [...classes].toSorted();
}

/**
 * The files a route's stylesheet has to scan, and which documents block on which sheet.
 *
 * A page that imports `sheet` without importing `full` (the app's whole utilities) can only be
 * styled by what `sheet` generates, so `sheet` scans every file such a page can draw: all it
 * imports, lazy imports too. Code a page only warms for the next one (`void … import()`) draws
 * nothing there, and that page brings `full`.
 */
export function findSheetSources(paths: {
  /** The app's `src/app` folder. */
  app: string;
  full: string;
  sheet: string;
}) {
  // Imports resolve to real paths, which a checkout reached through a link wouldn't match.
  const app = realpathSync(paths.app);
  const full = realpathSync(paths.full);
  const sheet = realpathSync(paths.sheet);
  const { importsOf, reach, sheetsOf } = createGraph(dirname(app));
  const sources = new Set<string>();
  const scoped: string[] = [];
  const unstyled: string[] = [];

  // Importing `full` itself settles most documents without reading the rest of what they draw.
  const undecided = documentChains(app).filter(
    ({ chain }) => !chain.some((file) => importsOf(file).always.includes(full)),
  );

  for (const { chain, document } of undecided) {
    const blocking = reach(chain, { lazy: false });
    // A document drawn whole inside a lazy frame (the 404, the global error) gets a sheet with that frame's code.
    const framed = reach([join(app, document)], { lazy: true });

    if (!blocking.has(full) && (blocking.has(sheet) || framed.has(sheet))) {
      scoped.push(document);
      reach(chain, { lazy: true }).forEach((file) => sources.add(file));
    } else if (!blocking.has(full) && !framed.has(full)) {
      unstyled.push(document);
    }
  }

  const everywhere = readScans(sheetsOf(full));
  const here = readScans(sheetsOf(sheet));
  const drawn = new Set([...sources].flatMap((file) => importsOf(file).packages));

  return {
    important: findImportantClasses(everywhere.files),
    scoped: scoped.toSorted(),
    // Only files `full` scans too, so `sheet` can never generate a class the app's sheet lacks.
    sources: [...sources].filter((file) => everywhere.files.has(file)).toSorted(),
    /** Packages whose own classes `full` scans, which a page of `sheet` draws and `sheet` doesn't scan. */
    unscanned: [...everywhere.packages]
      .filter((name) => drawn.has(name) && !here.packages.has(name))
      .toSorted(),
    unstyled: unstyled.toSorted(),
  };
}

function readText(file: string) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function pathFrom({ file, to }: { file: string; to: string }) {
  return relative(dirname(to), file).split(sep).join("/");
}

function sourceLine({ file, to }: { file: string; to: string }) {
  return `@source "${pathFrom({ file, to })}";\n`;
}

/**
 * `next typegen` and Knip load the config as a build does but compile no CSS, and the checks run them
 * beside a running `next dev`, whose list has to stay.
 */
function compilesNoCss() {
  return process.argv.some((arg) => arg === "typegen" || arg.endsWith("/knip.js"));
}

/** An unchanged list keeps its file, so `next dev` doesn't compile its CSS again. */
function writeList({ text, to }: { text: string; to: string }) {
  if (!compilesNoCss() && readText(to) !== text) {
    writeFileSync(to, text);
  }
}

/**
 * Writes `src/app/kit.sources.css`, our packages' part of an app's `@source` list: their files that
 * the app's own code imports, lazy imports too. With `everything` it is each package whole, since
 * `next dev` would miss a piece the app starts importing while it runs.
 */
export function writeKitSources({
  app: folder,
  everything = false,
  packages = ["ui"],
}: {
  /** The app's root folder. */
  app: string;
  everything?: boolean;
  /** The folders in `packages` the app draws with. */
  packages?: readonly string[];
}) {
  const app = realpathSync(folder);
  const beside = realpathSync(join(import.meta.dirname, "../.."));
  const kits = packages.map((name) => join(beside, name, "src"));
  const to = join(app, "src/app/kit.sources.css");
  const { reach } = createGraph(join(app, "src"));
  const markup = globSync(MARKUP, { cwd: app }).map((file) => join(app, file));

  const sources = everything
    ? kits
    : [...reach(markup, { lazy: true })]
        .filter((file) => SCANNED.test(file) && kits.some((kit) => isInside(file, kit)))
        .toSorted();

  writeList({ text: sources.map((file) => sourceLine({ file, to })).join(""), to });
}

/**
 * Writes `findSheetSources` as the `@source` list `sheet` imports, before the app's CSS is
 * compiled. With `everything` the list is all `full` scans (the sheet `scans` holds its sources).
 */
export function writeSheetSources({
  everything,
  scans,
  to,
  ...paths
}: {
  app: string;
  everything?: boolean;
  full: string;
  scans: string;
  sheet: string;
  to: string;
}) {
  const found = findSheetSources(paths);
  const sources = found.sources.map((file) => sourceLine({ file, to })).join("");

  const text = everything
    ? `@import "./${pathFrom({ file: scans, to })}";\n`
    : `${sources}@source inline("${found.important.join(" ")}");\n`;

  writeList({ text, to });
  return found;
}

/** What writes the list that a public site's sheet imports. The sheet is at `at` under the app's `src`. */
export function createSiteSheet({ app, at }: { app: string; at: string }) {
  const source = join(app, "src");
  const full = join(source, "app/utilities.css");
  const sheet = join(source, `${at}.css`);

  return ({ everything = false }: { everything?: boolean } = {}) => {
    const found = writeSheetSources({
      app: join(source, "app"),
      everything,
      full,
      scans: join(source, "app/sources.css"),
      sheet,
      to: join(source, `${at}.sources.css`),
    });

    return { ...found, full, sheet };
  };
}

/**
 * For an app with a public site: what its signed-in pages draw with, from the folders in `packages`, and
 * `public-site.css`, which a public page blocks on and which has only the classes those pages can draw.
 */
export function createAppSheets({ app, packages }: { app: string; packages: readonly string[] }) {
  const writePublicSources = createSiteSheet({ app, at: "app/public-site" });

  return ({ everything = false }: { everything?: boolean } = {}) => {
    writeKitSources({ app, everything, packages });
    return writePublicSources({ everything });
  };
}
