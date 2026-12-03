/* oxlint-disable no-console -- This CLI prints its result for CI. */
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const MIB = 1024 * 1024;
const LISTED_FILES = 10;

/** Folders only one function reads, too big for the shared budget. */
const ALLOWANCES = [
  {
    folder: "apps/main/src/lib/certificates/fonts/",
    function: "app/[lang]/c/[code]/image/[variant]/route.js",
  },
];

type Rule = {
  budget: number;
  counts: (functionName: string, file: string) => boolean;
  label: string;
};

type TracedFile = { bytes: number; functions: string[] };

function isPackageFile(file: string): boolean {
  return file.split(sep).includes("node_modules");
}

function isAllowed(functionName: string, file: string): boolean {
  return ALLOWANCES.some(
    (allowance) => allowance.function === functionName && file.startsWith(allowance.folder),
  );
}

/**
 * A function ships every file its trace lists besides its own build output. A path the tracer can't
 * work out at build time takes in the whole folder it starts from.
 */
const RULES: Rule[] = [
  {
    budget: 3 * MIB,
    // Vercel can bundle any of an app's functions together, so these share one budget.
    counts: (functionName, file) => !isPackageFile(file) && !isAllowed(functionName, file),
    label: "files from the repository's own folders, across every function",
  },
  {
    budget: 12 * MIB,
    // Vercel deploys every page in one function, so what one page traces, all of them carry.
    counts: (functionName) => functionName.endsWith("/page.js"),
    label: "files every page traces together",
  },
];

const { values } = parseArgs({
  options: {
    dist: { default: "apps/main/.next-e2e", type: "string" },
    root: { default: resolve(import.meta.dirname, "../.."), type: "string" },
  },
});

const dist = resolve(values.dist);
const root = resolve(values.root);
const server = join(dist, "server");

async function listTraces(): Promise<string[]> {
  const entries = await readdir(server, { recursive: true, withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".nft.json"))
    .map((entry) => join(entry.parentPath, entry.name));
}

async function readTrace(trace: string): Promise<string[]> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Next writes this shape; a different one fails below.
  const { files } = JSON.parse(await readFile(trace, "utf8")) as { files: string[] };

  return files
    .map((file) => resolve(dirname(trace), file))
    .filter((path) => !path.startsWith(`${dist}${sep}`));
}

async function sizeOf(path: string): Promise<number | null> {
  const stats = await stat(path).catch(() => null);
  return stats?.isFile() ? stats.size : null;
}

async function readTraces() {
  const traces = await listTraces();

  const functions = await Promise.all(
    traces.map(async (trace) => {
      const files = await readTrace(trace);
      return { files, name: relative(server, trace).replace(/\.nft\.json$/u, "") };
    }),
  );

  const paths = [...new Set(functions.flatMap(({ files }) => files))];
  const sizes = await Promise.all(paths.map(async (path) => [path, await sizeOf(path)] as const));

  return { functions, sizes: new Map(sizes) };
}

function mib(bytes: number): string {
  return `${(bytes / MIB).toFixed(2)} MiB`;
}

function describeFile(file: string, { bytes, functions }: TracedFile): string {
  const [first] = functions.toSorted((a, b) => a.length - b.length);
  const others = functions.length > 1 ? ` and ${functions.length - 1} more` : "";
  return `  ${mib(bytes)}  ${file}  (${first}${others})`;
}

function checkRule(rule: Rule, { functions, sizes }: Awaited<ReturnType<typeof readTraces>>) {
  const files = new Map<string, TracedFile>();

  for (const { files: paths, name } of functions) {
    for (const path of paths) {
      const file = relative(root, path);
      const bytes = sizes.get(path);

      if (bytes !== null && bytes !== undefined && rule.counts(name, file)) {
        const traced = files.get(file) ?? { bytes, functions: [] };
        traced.functions.push(name);
        files.set(file, traced);
      }
    }
  }

  const total = [...files.values()].reduce((sum, { bytes }) => sum + bytes, 0);
  const summary = `${rule.label}: ${files.size} files, ${mib(total)} (budget ${mib(rule.budget)}).`;

  if (total <= rule.budget) {
    return { failure: null, summary };
  }

  const biggest = [...files.entries()]
    .toSorted(([, a], [, b]) => b.bytes - a.bytes)
    .slice(0, LISTED_FILES)
    .map(([file, traced]) => describeFile(file, traced));

  return { failure: [`FAIL: ${summary}`, ...biggest].join("\n"), summary };
}

try {
  const traces = await readTraces();

  if (traces.functions.length === 0) {
    throw new Error(`No .nft.json traces under ${server}: build the app first.`);
  }

  const results = RULES.map((rule) => checkRule(rule, traces));
  const failures = results.flatMap(({ failure }) => (failure ? [failure] : []));

  if (failures.length > 0) {
    throw new Error(
      [
        ...failures,
        "Read a file through a literal path, such as join(process.cwd(), 'src/fonts/Inter.ttf'), so the tracer takes only that file. Keep what renders images (next/og, sharp, fonts) out of pages' imports: a page imports every opengraph-image file above it, so link a share card from metadata instead. A route that needs a big folder gets an allowance in scripts/perf/check-traced-files.mts.",
      ].join("\n"),
    );
  }

  for (const { summary } of results) {
    console.log(`PASS: ${summary}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
