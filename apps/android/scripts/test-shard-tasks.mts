import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseShardSpec, partitionWeightedItems } from "../../../scripts/e2e/shard-partition.mts";

const DEFAULT_MODULE_WEIGHT = 25;

/** Modules whose tests run in `style`, that contain no unit tests, or that only run on a device. */
const EXCLUDED_MODULES = new Set([
  ":baselineprofile",
  ":lint-checks",
  ":core:resources",
  ":schools:api",
  ":schools:app",
  ":schools:resources",
]);

/** Plain Kotlin, with one build and not a debug and a release one. */
const JVM_MODULES = new Set([":api", ":schools:paper"]);

/** Each module's test task in seconds on a CI runner; new modules fall back to `DEFAULT_MODULE_WEIGHT`. */
const MODULE_WEIGHTS: Readonly<Record<string, number>> = {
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
};

export function extractModules(settingsText: string): string[] {
  const modules = new Set<string>();

  for (const match of settingsText.matchAll(/"(?<module>:[^"]+)"/gu)) {
    const modulePath = match.groups?.module;

    if (modulePath && !EXCLUDED_MODULES.has(modulePath)) {
      modules.add(modulePath);
    }
  }

  return [...modules].toSorted((left, right) => left.localeCompare(right));
}

export function taskForModule(modulePath: string): string {
  return `${modulePath}:${JVM_MODULES.has(modulePath) ? "test" : "testDebugUnitTest"}`;
}

export function partitionModuleTasks({
  current,
  modules,
  total,
}: {
  current: number;
  modules: readonly string[];
  total: number;
}): string[] {
  return partitionWeightedItems({
    current,
    items: modules.map((modulePath) => ({
      key: taskForModule(modulePath),
      weight: MODULE_WEIGHTS[modulePath] ?? DEFAULT_MODULE_WEIGHT,
    })),
    total,
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      settings: { default: resolve(import.meta.dirname, "../settings.gradle.kts"), type: "string" },
      shard: { type: "string" },
    },
  });

  if (!values.shard) {
    throw new Error("Usage: node test-shard-tasks.mts --shard <current>/<total>");
  }

  const { current, total } = parseShardSpec(values.shard);
  const settingsText = await readFile(values.settings, "utf8");
  const modules = extractModules(settingsText);
  const tasks = partitionModuleTasks({ current, modules, total });

  process.stdout.write(`${tasks.join(" ")}\n`);
}

if (import.meta.main) {
  await main();
}
