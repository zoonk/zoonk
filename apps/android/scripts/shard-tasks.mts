import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseShardSpec, partitionWeightedItems } from "../../../scripts/e2e/shard-partition.mts";

type ShardKind = "lint" | "test";

const DEFAULT_MODULE_WEIGHT = 25;

/**
 * The modules with nothing to shard. `style` runs `:lint-checks`' tests, `:baselineprofile` runs only on
 * a device, the two `:resources` and the schools' `:app` have no unit tests, and lint reads neither the
 * generated `:api`s nor the schools' `:paper`, which is plain Kotlin.
 */
const EXCLUDED_MODULES: Readonly<Record<ShardKind, ReadonlySet<string>>> = {
  lint: new Set([":api", ":baselineprofile", ":lint-checks", ":schools:api", ":schools:paper"]),
  test: new Set([
    ":baselineprofile",
    ":core:resources",
    ":lint-checks",
    ":schools:api",
    ":schools:app",
    ":schools:resources",
  ]),
};

/** Each module's task in seconds on a CI runner; new modules fall back to `DEFAULT_MODULE_WEIGHT`. */
const MODULE_WEIGHTS: Readonly<Record<ShardKind, Readonly<Record<string, number>>>> = {
  lint: {
    ":app": 26,
    ":core:data": 90,
    ":core:designsystem": 89,
    ":core:lesson": 94,
    ":core:navigation": 8,
    ":core:resources": 5,
    ":core:tutor": 18,
    ":core:ui": 57,
    ":feature:account": 20,
    ":feature:brands": 13,
    ":feature:catalog": 10,
    ":feature:conversation": 11,
    ":feature:exam": 22,
    ":feature:home": 13,
    ":feature:onboarding": 25,
    ":feature:people": 11,
    ":feature:player": 17,
    ":feature:practice": 15,
    ":feature:stages": 13,
  },
  test: {
    ":api": 4,
    ":app": 30,
    ":core:data": 12,
    ":core:designsystem": 30,
    ":core:lesson": 21,
    ":core:navigation": 3,
    ":core:question": 12,
    ":core:runtime": 12,
    ":core:tutor": 14,
    ":core:ui": 30,
    ":feature:account": 28,
    ":feature:catalog": 21,
    ":feature:conversation": 40,
    ":feature:exam": 17,
    ":feature:home": 19,
    ":feature:onboarding": 26,
    ":feature:player": 93,
    ":feature:practice": 24,
    ":feature:stages": 25,
    ":schools:core": 7,
    ":schools:enter": 4,
    ":schools:paper": 5,
    ":schools:today": 4,
  },
};

/** Plain Kotlin, with one build and not a debug and a release one. */
const JVM_MODULES = new Set([":api", ":schools:paper"]);

export function extractModules(settingsText: string, kind: ShardKind): string[] {
  const modules = new Set<string>();

  for (const match of settingsText.matchAll(/"(?<module>:[^"]+)"/gu)) {
    const modulePath = match.groups?.module;

    if (modulePath && !EXCLUDED_MODULES[kind].has(modulePath)) {
      modules.add(modulePath);
    }
  }

  return [...modules].toSorted((left, right) => left.localeCompare(right));
}

export function taskForModule(modulePath: string, kind: ShardKind): string {
  if (kind === "lint") {
    return `${modulePath}:lintAnalyzeRelease`;
  }

  return `${modulePath}:${JVM_MODULES.has(modulePath) ? "test" : "testDebugUnitTest"}`;
}

export function partitionModuleTasks({
  current,
  kind,
  modules,
  total,
}: {
  current: number;
  kind: ShardKind;
  modules: readonly string[];
  total: number;
}): string[] {
  return partitionWeightedItems({
    current,
    items: modules.map((modulePath) => ({
      key: taskForModule(modulePath, kind),
      weight: MODULE_WEIGHTS[kind][modulePath] ?? DEFAULT_MODULE_WEIGHT,
    })),
    total,
  });
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      settings: { default: resolve(import.meta.dirname, "../settings.gradle.kts"), type: "string" },
      shard: { type: "string" },
    },
  });

  const [kind] = positionals;

  if (!values.shard || (kind !== "lint" && kind !== "test")) {
    throw new Error("Usage: node shard-tasks.mts <lint|test> --shard <current>/<total>");
  }

  const { current, total } = parseShardSpec(values.shard);
  const settingsText = await readFile(values.settings, "utf8");
  const modules = extractModules(settingsText, kind);
  const tasks = partitionModuleTasks({ current, kind, modules, total });

  process.stdout.write(`${tasks.join(" ")}\n`);
}

if (import.meta.main) {
  await main();
}
