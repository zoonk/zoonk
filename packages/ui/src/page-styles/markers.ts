import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";

const MARKER = /<PageStyles\s+file="(?<file>[^"]+)"/gu;
const ROUTE_FILE = /^(?:layout|template|loading|error|not-found|page)\.(?:tsx|ts|jsx|js|mdx)$/u;
const MARKABLE = /^(?:page|layout|global-not-found)\.(?:tsx|jsx|mdx)$/u;
const ROUTE_SOURCE = /\.(?:tsx|ts|jsx|js|mdx)$/u;

export type Marker = {
  /** Relative to the app's `src/app`, as the marker writes it. */
  file: string;
  /** A root layout's marker names every screen's sheet. */
  root: boolean;
  /** The route files that can render with it, relative to `src/app`. */
  routeFiles: string[];
};

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export function toPosix(path: string) {
  return path.split(sep).join("/");
}

function within(dir: string, inner: string) {
  return inner === dir || inner.startsWith(`${dir}${sep}`);
}

function isPage(file: string) {
  return basename(file).startsWith("page.");
}

/** What can render with this page or layout: the route files around it, and for a layout every route file under it. */
function routeFilesFor({
  appDir,
  file,
  routeFiles,
}: {
  appDir: string;
  file: string;
  routeFiles: string[];
}) {
  const dir = dirname(file);
  const isLayout = basename(file).startsWith("layout.");

  return routeFiles
    .filter((routeFile) => {
      const routeDir = dirname(routeFile);
      const around = within(routeDir, dir) && !isPage(routeFile);
      return routeFile === file || around || (isLayout && within(dir, routeDir));
    })
    .map((routeFile) => toPosix(relative(appDir, routeFile)));
}

function namedFiles({ appDir, file }: { appDir: string; file: string }) {
  const own = toPosix(relative(appDir, file));
  const named = [...readFileSync(file, "utf8").matchAll(MARKER)].map((match) => match.groups?.file);

  for (const name of named) {
    if (name !== own) {
      throw new Error(
        `<PageStyles file="${name}"> in ${own} must name its own file: write file="${own}".`,
      );
    }
  }

  if (named.length > 0 && !MARKABLE.test(basename(file))) {
    throw new Error(`<PageStyles> in ${own} must sit in a page, a layout or global-not-found.`);
  }

  return named.length > 0;
}

function missingMarkers({
  appDir,
  isRoot,
  layouts,
  marked,
  routeFiles,
}: {
  appDir: string;
  isRoot: (layout: string) => boolean;
  layouts: string[];
  marked: Set<string>;
  routeFiles: string[];
}) {
  const own = (file: string) => toPosix(relative(appDir, file));
  const markedLayouts = layouts.filter((layout) => marked.has(layout) && !isRoot(layout));

  const roots = layouts
    .filter((layout) => isRoot(layout) && !marked.has(layout))
    .map(
      (layout) =>
        `${own(layout)} needs <PageStyles file="${own(layout)}" /> inside <PageStylesRoot>.`,
    );

  const pages = routeFiles
    .filter((page) => isPage(page) && !marked.has(page))
    .filter((page) => !markedLayouts.some((layout) => within(dirname(layout), dirname(page))))
    .map(
      (page) =>
        `${own(page)} needs <PageStyles file="${own(page)}" /> in its shell, outside any Suspense, so a hard load blocks only on its own styles.`,
    );

  return [...roots, ...pages];
}

/**
 * Every `<PageStyles file="…">` in the app. A root layout's marker names every screen's sheet, and
 * every page needs its own marker or a marked layout around it, or it would block on every screen's
 * styles.
 */
export function findMarkers(appDir: string): Marker[] {
  const files = walk(appDir).filter((file) => ROUTE_SOURCE.test(file));
  const routeFiles = files.filter((file) => ROUTE_FILE.test(basename(file)));
  const layouts = routeFiles.filter((file) => basename(file).startsWith("layout."));

  const isRoot = (layout: string) =>
    !layouts.some((other) => other !== layout && within(dirname(other), dirname(layout)));

  const marked = new Set(files.filter((file) => namedFiles({ appDir, file })));
  const problems = missingMarkers({ appDir, isRoot, layouts, marked, routeFiles });

  if (problems.length > 0) {
    throw new Error(`Page styles:\n${problems.join("\n")}`);
  }

  return [...marked].map((file) => {
    const root = layouts.includes(file) && isRoot(file);

    return {
      file: toPosix(relative(appDir, file)),
      root,
      routeFiles: root
        ? []
        : routeFilesFor({ appDir, file, routeFiles: [...new Set([file, ...routeFiles])] }),
    };
  });
}
