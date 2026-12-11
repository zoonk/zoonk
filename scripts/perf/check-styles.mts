/* oxlint-disable no-console -- This CLI prints its result for CI. */
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import {
  findMarkers,
  planPageStyles,
  sheetEntry,
} from "../../packages/ui/src/page-styles/build.ts";
import { builtDocumentProblems } from "./styles-built.mts";
import {
  BLOCKING_CSS_BUDGET,
  ROOT,
  UNBUDGETED_APPS,
  compileSheet,
  foreignSources,
  gzipBytes,
  kilobytes,
  nextApps,
  outOfOrder,
  unscannedSheets,
} from "./styles.mts";

const USAGE = `Usage: pnpm perf:styles [--built <app> --dist <folder>]

With no options, checks every Next app without a build: no app's stylesheet scans another app's
files, and each sheet a page blocks on stays under ${kilobytes(BLOCKING_CSS_BUDGET)} gzipped, in the
order of the app's full sheet. With --built, checks what each prerendered document of that build
blocks on and preloads.`;

const PARALLEL_COMPILES = 8;
const SHARED_THEME = join(ROOT, "packages/ui/src/styles/globals.css");

const { values } = parseArgs({
  options: {
    built: { type: "string" },
    dist: { type: "string" },
    help: { default: false, short: "h", type: "boolean" },
  },
});

async function sharedThemeProblems() {
  const theme = await readFile(SHARED_THEME, "utf8");
  const scans = theme.includes("@source") || !theme.includes("source(none)");
  const where = relative(ROOT, SHARED_THEME);

  return scans
    ? [
        `${where} must import Tailwind with source(none) and scan nothing: each app lists its own sources.`,
      ]
    : [];
}

async function inBatches<Item, Result>(
  items: Item[],
  work: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];

  for (let start = 0; start < items.length; start += PARALLEL_COMPILES) {
    const batch = items.slice(start, start + PARALLEL_COMPILES).map((item) => work(item));
    // oxlint-disable-next-line no-await-in-loop -- Batches keep the compiles from taking every core of a shared machine.
    results.push(...(await Promise.all(batch)));
  }

  return results;
}

/** Whether a root layout of the app renders `PageStylesRoot`, so each page blocks only on its own sheet. */
async function usesPageStyles(app: string) {
  const appDir = join(ROOT, "apps", app, "src", "app");
  const files = await readdir(appDir, { recursive: true });

  const layouts = files.filter(
    (file) => file.endsWith("layout.tsx") || file.endsWith("global-not-found.tsx"),
  );

  const texts = await Promise.all(layouts.map((file) => readFile(join(appDir, file), "utf8")));
  return texts.some((text) => text.includes("<PageStylesRoot>"));
}

async function pageSheetProblems({ app, work }: { app: string; work: string }) {
  const appRoot = join(ROOT, "apps", app);

  const full = await compileSheet({
    entry: join(appRoot, "src/app/globals.css"),
    out: join(work, "full.css"),
  });

  const markers = findMarkers(join(appRoot, "src", "app")).filter((marker) => !marker.root);
  const plans = await planPageStyles({ appRoot, fullSheet: "src/app/globals.css", markers });

  const sheets = await inBatches(plans, async (plan) => {
    const index = plans.indexOf(plan);
    const entry = join(work, `${index}.css`);

    await writeFile(
      entry,
      sheetEntry({ from: work, sources: plan.sources, theme: join(appRoot, "src/app/theme.css") }),
    );

    const css = await compileSheet({ entry, out: join(work, `${index}.out.css`) });
    return { css, file: plan.file };
  });

  return sheets.flatMap(({ css, file }) => {
    const bytes = gzipBytes(css);
    const misplaced = outOfOrder({ part: css, whole: full });
    const where = `apps/${app}/src/app/${file}`;

    return [
      ...(bytes > BLOCKING_CSS_BUDGET
        ? [
            `${where} blocks on ${kilobytes(bytes)} of CSS, over ${kilobytes(BLOCKING_CSS_BUDGET)}: wrap an import() that only serves a later tap in withFullStyles(), or split what the page draws.`,
          ]
        : []),
      ...(misplaced.length > 0
        ? [
            `${where}'s sheet orders ${misplaced.slice(0, 3).join(", ")} differently from the full sheet: page sheets must start from the full sheet's theme unchanged.`,
          ]
        : []),
    ];
  });
}

async function singleSheetProblems({ app, work }: { app: string; work: string }) {
  if (UNBUDGETED_APPS.has(app)) {
    return [];
  }

  const css = await compileSheet({
    entry: join(ROOT, "apps", app, "src/app/globals.css"),
    out: join(work, `${app}.css`),
  });

  const bytes = gzipBytes(css);

  return bytes > BLOCKING_CSS_BUDGET
    ? [
        `apps/${app} blocks every page on ${kilobytes(bytes)} of CSS, over ${kilobytes(BLOCKING_CSS_BUDGET)}: give its pages their own sheets with PageStylesRoot (packages/ui/src/page-styles).`,
      ]
    : [];
}

async function appProblems(app: string) {
  const work = await mkdtemp(join(tmpdir(), `styles-${app}-`));
  const sources = await foreignSources(app);

  const sheets = (await usesPageStyles(app))
    ? await pageSheetProblems({ app, work })
    : await singleSheetProblems({ app, work });

  return [...sources, ...sheets];
}

async function main() {
  if (values.help) {
    console.log(USAGE);
    return;
  }

  if (values.built) {
    const problems = await builtDocumentProblems({
      app: values.built,
      dist: values.dist ?? join("apps", values.built, ".next"),
      pageStyles: await usesPageStyles(values.built),
    });

    report(problems);
    return;
  }

  const apps = await nextApps();
  const problems = [...(await sharedThemeProblems()), ...(await unscannedSheets())];

  for (const app of apps) {
    // oxlint-disable-next-line no-await-in-loop -- One app at a time keeps the compiles to a batch.
    problems.push(...(await appProblems(app).catch((error: unknown) => [String(error)])));
  }

  console.log(`Checked the stylesheets of ${apps.join(", ")}.`);
  report(problems);
}

function report(problems: string[]) {
  if (problems.length === 0) {
    console.log("Every page blocks only on its own styles.");
    return;
  }

  console.error(problems.join("\n"));
  process.exitCode = 1;
}

await main();
