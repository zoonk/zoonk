import { readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isJsonObject } from "../../packages/utils/src/json.ts";

export type ShardSuite = "api" | "main" | "player";
export type OutputFormat = "path" | "playwright-regex";

const PLAYWRIGHT_FILE_PATTERN = /\.(?:spec|test)\.[cm]?[jt]sx?$/u;
const VITEST_FILE_PATTERN = /\.test\.tsx?$/u;
const TEST_CALL_PATTERN = /(?:^|\s)(?:test|it)(?:\.(?:skip|only|fixme|fail|slow))?\s*\(/gu;

const FALLBACK_SECONDS_PER_TEST: Record<ShardSuite, number> = { api: 1, main: 4.5, player: 1.5 };

function parseShardSpec(spec: string): { current: number; total: number } {
  const match = /^(?<current>\d+)\/(?<total>\d+)$/u.exec(spec);
  const current = Number(match?.groups?.current);
  const total = Number(match?.groups?.total);

  if (!match || current < 1 || total < 1 || current > total) {
    throw new Error(`Invalid --shard value "${spec}". Expected "<current>/<total>" (1-based).`);
  }

  return { current, total };
}

export function toPlaywrightFileRegex(relativePath: string): string {
  const escaped = relativePath.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
  return `/${escaped}$`;
}

export function estimateFileWeight({
  content,
  durations,
  file,
  suite,
}: {
  content: string;
  durations: Record<string, number>;
  file: string;
  suite: ShardSuite;
}): number {
  const recorded = durations[file];

  if (typeof recorded === "number" && recorded > 0) {
    return recorded;
  }

  const testCount = Math.max(1, [...content.matchAll(TEST_CALL_PATTERN)].length);
  return testCount * FALLBACK_SECONDS_PER_TEST[suite];
}

function lightestBinIndex(loads: readonly number[]): number {
  return loads.reduce((best, load, index) => (load < (loads[best] ?? Infinity) ? index : best), 0);
}

export function partitionShard({
  current,
  total,
  weights,
}: {
  current: number;
  total: number;
  weights: readonly { file: string; weight: number }[];
}): string[] {
  const bins: string[][] = Array.from({ length: total }, () => []);
  const loads: number[] = Array.from({ length: total }, () => 0);

  const ordered = weights.toSorted(
    (left, right) => right.weight - left.weight || left.file.localeCompare(right.file),
  );

  for (const { file, weight } of ordered) {
    const target = lightestBinIndex(loads);
    bins[target]?.push(file);
    loads[target] = (loads[target] ?? 0) + weight;
  }

  return (bins[current - 1] ?? []).toSorted((left, right) => left.localeCompare(right));
}

export async function listTestFiles({
  directory,
  excludes,
  root,
  suite,
}: {
  directory: string;
  excludes: readonly string[];
  root: string;
  suite: ShardSuite;
}): Promise<string[]> {
  const entries = await readdir(join(root, directory), { recursive: true, withFileTypes: true });
  const excluded = new Set(excludes);
  const pattern = suite === "player" ? VITEST_FILE_PATTERN : PLAYWRIGHT_FILE_PATTERN;

  return entries
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((file) => !excluded.has(file))
    .toSorted((left, right) => left.localeCompare(right));
}

function parseSuiteDurations(raw: string, suite: ShardSuite): Record<string, number> {
  const parsed: unknown = JSON.parse(raw);

  if (!isJsonObject(parsed)) {
    return {};
  }

  const section = parsed[suite];

  if (!isJsonObject(section)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(section).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number",
    ),
  );
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      dir: { type: "string" },
      exclude: { default: [], multiple: true, type: "string" },
      format: { default: "path", type: "string" },
      root: { type: "string" },
      shard: { type: "string" },
      suite: { type: "string" },
    },
  });

  const suite = values.suite;
  const format = values.format;

  if (
    !values.root ||
    !values.dir ||
    !values.shard ||
    (suite !== "api" && suite !== "main" && suite !== "player") ||
    (format !== "path" && format !== "playwright-regex")
  ) {
    throw new Error(
      "Usage: node scripts/e2e/shard-tests.mts --root <dir> --dir <subdir> --suite <main|api|player> --shard <current>/<total> [--exclude <path>] [--format path|playwright-regex]",
    );
  }

  const root = resolve(values.root);
  const { current, total } = parseShardSpec(values.shard);
  const durationsPath = resolve(import.meta.dirname, "shard-durations.json");

  const [files, durationsJson] = await Promise.all([
    listTestFiles({ directory: values.dir, excludes: values.exclude, root, suite }),
    readFile(durationsPath, "utf8"),
  ]);

  const durations = parseSuiteDurations(durationsJson, suite);

  const weights = await Promise.all(
    files.map(async (file) => ({
      file,
      weight: estimateFileWeight({
        content: file in durations ? "" : await readFile(join(root, file), "utf8"),
        durations,
        file,
        suite,
      }),
    })),
  );

  const selected = partitionShard({ current, total, weights });

  if (selected.length === 0) {
    return;
  }

  const lines =
    format === "playwright-regex" ? selected.map((file) => toPlaywrightFileRegex(file)) : selected;

  process.stdout.write(`${lines.join("\n")}\n`);
}

if (import.meta.main) {
  await main();
}
