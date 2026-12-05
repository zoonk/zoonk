/* oxlint-disable no-console -- This CLI prints its result for CI. */
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { z } from "zod";

const COMMENT_MARKER = "<!-- first-load-js -->";

/** A change smaller than this is an icon or a string; anything bigger is a library or a feature. */
const NOTICEABLE_BYTES = 5000;
const NOTICEABLE = `${NOTICEABLE_BYTES / 1000} KB`;
const LISTED_PAGES = 10;

const routeStatsSchema = z.array(
  z.object({ firstLoadChunkPaths: z.array(z.string()), route: z.string() }),
);

const reportSchema = z.record(z.string(), z.number());

type FirstLoadReport = z.infer<typeof reportSchema>;

type PageChange = { after: number; before: number; route: string };

/**
 * Gzipped bytes of the JavaScript each route loads before it can respond, from the stats every
 * Turbopack production build writes beside its output.
 */
async function measureFirstLoad({
  app,
  distDir,
}: {
  app: string;
  distDir: string;
}): Promise<FirstLoadReport> {
  const stats = routeStatsSchema.parse(
    JSON.parse(await readFile(join(app, distDir, "diagnostics/route-bundle-stats.json"), "utf8")),
  );

  const paths = [...new Set(stats.flatMap((stat) => stat.firstLoadChunkPaths))];
  const sizes = new Map(await Promise.all(paths.map((path) => gzippedSize({ app, path }))));

  return Object.fromEntries(
    stats.map((stat) => [stat.route, sumSizes({ paths: stat.firstLoadChunkPaths, sizes })]),
  );
}

async function gzippedSize({ app, path }: { app: string; path: string }) {
  return [path, gzipSync(await readFile(join(app, path))).length] as const;
}

function sumSizes({ paths, sizes }: { paths: string[]; sizes: Map<string, number> }) {
  return paths.reduce((total, path) => total + (sizes.get(path) ?? 0), 0);
}

function noticeableChanges({
  base,
  head,
}: {
  base: FirstLoadReport;
  head: FirstLoadReport;
}): PageChange[] {
  return Object.entries(head)
    .filter(([route]) => route in base)
    .map(([route, after]) => ({ after, before: base[route] ?? 0, route }))
    .filter((change) => Math.abs(change.after - change.before) >= NOTICEABLE_BYTES)
    .toSorted((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
}

function kilobytes(bytes: number) {
  return `${(bytes / 1000).toFixed(1)} KB`;
}

function signedKilobytes(bytes: number) {
  return `${bytes > 0 ? "+" : "−"}${kilobytes(Math.abs(bytes))}`;
}

function changeRow({ after, before, route }: PageChange) {
  const percent = before > 0 ? ` (${signedPercent((after - before) / before)})` : "";

  return `| \`${route}\` | ${kilobytes(before)} | ${kilobytes(after)} | ${signedKilobytes(after - before)}${percent} |`;
}

function signedPercent(ratio: number) {
  return `${ratio > 0 ? "+" : "−"}${Math.abs(ratio * 100).toFixed(1)}%`;
}

function changesTable(changes: PageChange[]) {
  const more = changes.length - LISTED_PAGES;

  return [
    "| Page | Before | After | Change |",
    "| --- | ---: | ---: | ---: |",
    ...changes.slice(0, LISTED_PAGES).map((change) => changeRow(change)),
    more > 0 ? `\nAnd ${more} more ${more === 1 ? "page" : "pages"}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

type Baseline = { commit: string; stale: boolean };

function comparedWith({ commit, stale }: Baseline) {
  const compared = `Main's E2E build, gzipped, compared with \`main\` at ${commit}.`;

  return stale
    ? `${compared} Newer commits on \`main\` aren't measured yet, so their changes count here too.`
    : compared;
}

function formatReport({
  baseline,
  changes,
}: {
  baseline: Baseline;
  changes: PageChange[];
}): string {
  const heading = "### JavaScript a page loads before it works";
  const compared = comparedWith(baseline);

  if (changes.length === 0) {
    return [COMMENT_MARKER, heading, `No page changes by ${NOTICEABLE} or more. ${compared}`].join(
      "\n\n",
    );
  }

  return [
    COMMENT_MARKER,
    heading,
    `This pull request changes what a page sends before a tap works by ${NOTICEABLE} or more. ${compared}`,
    changesTable(changes),
    "A phone downloads, parses and runs all of it before the page responds. Keep growth only for what the first screen needs and say why in the pull request; load the rest when it's used. To see what grew, run `pnpm --filter main analyze --output --snapshot before` on `main` and `--snapshot after` here, then follow the [bundle optimizer](https://github.com/zoonk/zoonk/blob/main/.agents/skills/next-bundle-optimizer/SKILL.md).",
  ].join("\n\n");
}

async function readReport(path: string) {
  return reportSchema.parse(JSON.parse(await readFile(path, "utf8")));
}

async function compare({
  base,
  baseline,
  head,
  out,
}: {
  base: string;
  baseline: Baseline;
  head: string;
  out: string;
}) {
  const changes = noticeableChanges({ base: await readReport(base), head: await readReport(head) });

  await writeFile(out, `${formatReport({ baseline, changes })}\n`);
  console.log(`changed=${changes.length > 0}`);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      app: { default: resolve(import.meta.dirname, "../../apps/main"), type: "string" },
      base: { type: "string" },
      "base-commit": { type: "string" },
      "dist-dir": { default: ".next-e2e", type: "string" },
      head: { type: "string" },
      out: { type: "string" },
      stale: { default: false, type: "boolean" },
    },
  });

  const [command] = positionals;

  if (command === "measure" && values.out) {
    const report = await measureFirstLoad({ app: values.app, distDir: values["dist-dir"] });
    await writeFile(values.out, `${JSON.stringify(report, null, 2)}\n`);
    return;
  }

  if (command === "compare" && values.base && values.head && values["base-commit"] && values.out) {
    await compare({
      base: values.base,
      baseline: { commit: values["base-commit"], stale: values.stale },
      head: values.head,
      out: values.out,
    });

    return;
  }

  throw new Error(
    "Usage: first-load-js.mts measure --out <file> [--app <dir>] [--dist-dir <dir>]\n" +
      "       first-load-js.mts compare --base <file> --head <file> --base-commit <sha> [--stale] --out <file>",
  );
}

await main();
