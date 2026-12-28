/* oxlint-disable no-console -- This CLI prints its result for CI. */
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const MIB = 1024 * 1024;
const LISTED_FILES = 10;

const MAIN_CERTIFICATE_IMAGE = "app/[lang]/c/[code]/image/[variant]/route.js";
const MAIN_CERTIFICATE_FONTS = "apps/main/src/lib/certificates/fonts/";
const SHARED_TEXT_FONTS = "packages/core/src/images/fonts/";

const MAIN_SHARE_CARDS = [
  "app/[lang]/share-card/route.js",
  "app/[lang]/share-card/[...page]/route.js",
  "app/[lang]/(app)/(catalog)/people/[username]/share-card/route.js",
  "app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/share-card/route.js",
];

const IMAGE_RENDERER = [
  "node_modules/sharp/",
  "node_modules/@img/sharp-",
  "next/dist/compiled/@vercel/og/",
];

type Restriction = { files: string[]; functions: string[] };

/**
 * Per app, the files only the functions named beside them may ship. What renders images is too big
 * for every other function to carry, so one anywhere else fails the check, however small.
 */
const RESTRICTED: Record<string, Restriction[]> = {
  main: [
    { files: [MAIN_CERTIFICATE_FONTS, SHARED_TEXT_FONTS], functions: [MAIN_CERTIFICATE_IMAGE] },
    {
      files: [
        "Geist-400.ttf",
        "Geist-500.ttf",
        "Geist-640.ttf",
        "GeistMono-400.ttf",
        "NotoSans-400.ttf",
      ].map((font) => `${MAIN_CERTIFICATE_FONTS}${font}`),
      functions: MAIN_SHARE_CARDS,
    },
    { files: IMAGE_RENDERER, functions: [MAIN_CERTIFICATE_IMAGE, ...MAIN_SHARE_CARDS] },
  ],
};

type Rule = {
  budget: number;
  counts: (functionName: string, file: string) => boolean;
  label: string;
  /** Checks what each function ships with the functions deployed beside it, not only what it traces. */
  shipped?: boolean;
};

type Entry = { bytes: number; file: string };
type TracedFunction = { files: Entry[]; name: string };
type TracedFile = { bytes: number; functions: Set<string> };

const { values } = parseArgs({
  options: {
    dist: { default: "apps/main/.next-e2e", type: "string" },
    root: { default: resolve(import.meta.dirname, "../.."), type: "string" },
  },
});

const dist = resolve(values.dist);
const root = await realpath(resolve(values.root));
const server = join(dist, "server");
const restrictions = RESTRICTED[basename(dirname(dist))] ?? [];

function isPackageFile(file: string): boolean {
  return file.split(sep).includes("node_modules");
}

function restrictionsOf(file: string): Restriction[] {
  return restrictions.filter(({ files }) => files.some((fragment) => file.includes(fragment)));
}

function isMisplaced(functionName: string, file: string): boolean {
  const matching = restrictionsOf(file);

  return matching.length > 0 && !matching.some(({ functions }) => functions.includes(functionName));
}

/**
 * A function ships every file its trace lists besides its own build output. A path the tracer can't
 * work out at build time takes in the whole folder it starts from.
 */
const RULES: Rule[] = [
  {
    budget: 0,
    counts: isMisplaced,
    label: "restricted files outside the functions allowed them",
    shipped: true,
  },
  {
    budget: 3 * MIB,
    // Vercel can bundle any of an app's functions together, so these share one budget.
    counts: (_functionName, file) => !isPackageFile(file) && restrictionsOf(file).length === 0,
    label: "files from the repository's own folders, across every function",
  },
  {
    budget: 12 * MIB,
    // Vercel deploys every page in one function, so what one page traces, all of them carry.
    counts: (functionName) => functionName.endsWith("/page.js"),
    label: "files every page traces together",
  },
];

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

/** The file an entry ships, by its real path so a link and its target count once; null for a folder. */
async function resolveEntry(path: string): Promise<Entry | "missing" | null> {
  const real = await realpath(path).catch(() => null);

  if (!real) {
    return "missing";
  }

  const stats = await stat(real);
  return stats.isFile() ? { bytes: stats.size, file: relative(root, real) } : null;
}

/** The limits Next records for each route that sets its own, such as `maxDuration`. */
async function readLimits(): Promise<Record<string, unknown>> {
  const manifest = await readFile(join(server, "functions-config-manifest.json"), "utf8").catch(
    () => null,
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Next writes this shape.
  return manifest ? (JSON.parse(manifest) as { functions: Record<string, unknown> }).functions : {};
}

/** The route a function serves as Next's manifests name it, without route groups or slots. */
function routeOf(functionName: string): string {
  const segments = functionName
    .split("/")
    .slice(1, -1)
    .filter((segment) => !/^\(.*\)$/u.test(segment) && !segment.startsWith("@"));

  return `/${segments.join("/")}`;
}

/**
 * Vercel deploys the pages, or the routes, that share their limits as one function, so a file one of
 * them traces ships with all of them.
 */
function shipTogether(functions: TracedFunction[], limits: Record<string, unknown>) {
  const groupOf = (name: string) => {
    const kind = /\/(?<kind>page|route)\.js$/u.exec(name)?.groups?.kind ?? name;
    return `${kind} ${JSON.stringify(limits[routeOf(name)] ?? {})}`;
  };

  const groups = new Map<string, Map<string, Entry>>();

  for (const { files, name } of functions) {
    const group = groups.get(groupOf(name)) ?? new Map<string, Entry>();

    for (const entry of files) {
      group.set(entry.file, entry);
    }

    groups.set(groupOf(name), group);
  }

  return functions.map(({ name }) => ({
    files: [...(groups.get(groupOf(name))?.values() ?? [])],
    name,
  }));
}

async function readTraces() {
  const traces = await listTraces();

  const listed = await Promise.all(
    traces.map(async (trace) => ({
      name: relative(server, trace).replace(/\.nft\.json$/u, ""),
      paths: await readTrace(trace),
    })),
  );

  const paths = [...new Set(listed.flatMap((trace) => trace.paths))];

  const entries = new Map(
    await Promise.all(paths.map(async (path) => [path, await resolveEntry(path)] as const)),
  );

  const traced = listed.map(({ name, paths: tracePaths }) => ({
    files: tracePaths.flatMap((path) => {
      const entry = entries.get(path);
      return entry && entry !== "missing" ? [entry] : [];
    }),
    name,
  }));

  const missing = listed.flatMap(({ name, paths: tracePaths }) =>
    tracePaths
      .filter((path) => entries.get(path) === "missing")
      .map((path) => `  ${relative(root, path)}  (${name})`),
  );

  return { missing, shipped: shipTogether(traced, await readLimits()), traced };
}

function mib(bytes: number): string {
  return `${(bytes / MIB).toFixed(2)} MiB`;
}

function describeFile(file: string, { bytes, functions }: TracedFile): string {
  const [first] = [...functions].toSorted((a, b) => a.length - b.length);
  const others = functions.size > 1 ? ` and ${functions.size - 1} more` : "";
  return `  ${mib(bytes)}  ${file}  (${first}${others})`;
}

function checkRule(rule: Rule, functions: TracedFunction[]) {
  const files = new Map<string, TracedFile>();

  for (const { files: entries, name } of functions) {
    for (const { bytes, file } of entries) {
      if (rule.counts(name, file)) {
        const entry = files.get(file) ?? { bytes, functions: new Set<string>() };
        entry.functions.add(name);
        files.set(file, entry);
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
  const { missing, shipped, traced } = await readTraces();

  if (traced.length === 0) {
    throw new Error(`No .nft.json traces under ${server}: build the app first.`);
  }

  if (missing.length > 0) {
    throw new Error(
      [
        `FAIL: the traces list ${missing.length} files that can't be read, so what the functions ship can't be measured. Install dependencies and build again.`,
        ...missing.slice(0, LISTED_FILES),
      ].join("\n"),
    );
  }

  const results = RULES.map((rule) => checkRule(rule, rule.shipped ? shipped : traced));
  const failures = results.flatMap(({ failure }) => (failure ? [failure] : []));

  if (failures.length > 0) {
    throw new Error(
      [
        ...failures,
        "Read a file through a literal path, such as join(process.cwd(), 'src/fonts/Inter.ttf'), so the tracer takes only that file. Keep what renders images (next/og, sharp, fonts) out of pages' imports: a page imports every opengraph-image file above it, so link a share card from metadata instead. Vercel deploys routes with the same limits as one function, so a route that draws images sets a limit of its own (maxDuration). A function that needs a restricted file gets it in RESTRICTED in scripts/perf/check-traced-files.mts.",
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
