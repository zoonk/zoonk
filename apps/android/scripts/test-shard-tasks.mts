import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_MODULE_WEIGHT = 25;

/** Modules whose tests run in `style` or that contain no unit tests. */
const EXCLUDED_MODULES = new Set([":lint-checks", ":core:resources"]);

/** Measured CI test durations (including `:app`'s cross-module compile path); new modules fall back to `DEFAULT_MODULE_WEIGHT`. */
const MODULE_WEIGHTS: Readonly<Record<string, number>> = {
  ":api": 4,
  ":app": 55,
  ":core:data": 15,
  ":core:designsystem": 25,
  ":core:navigation": 4,
  ":core:ui": 20,
  ":feature:account": 24,
  ":feature:activities": 9,
  ":feature:catalog": 19,
  ":feature:conversation": 34,
  ":feature:exam": 10,
  ":feature:onboarding": 36,
  ":feature:plan": 20,
  ":feature:player": 105,
  ":feature:practice": 20,
  ":feature:today": 11,
};

export function parseShardSpec(spec: string): { current: number; total: number } {
  const match = /^(?<current>\d+)\/(?<total>\d+)$/u.exec(spec);
  const current = Number(match?.groups?.current);
  const total = Number(match?.groups?.total);

  if (!match || current < 1 || total < 1 || current > total) {
    throw new Error(`Invalid --shard value "${spec}". Expected "<current>/<total>" (1-based).`);
  }

  return { current, total };
}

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
  return modulePath === ":api" ? ":api:test" : `${modulePath}:testDebugUnitTest`;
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
  const bins: string[][] = Array.from({ length: total }, () => []);
  const loads: number[] = Array.from({ length: total }, () => 0);

  const ordered = modules.toSorted((left, right) => {
    const leftWeight = MODULE_WEIGHTS[left] ?? DEFAULT_MODULE_WEIGHT;
    const rightWeight = MODULE_WEIGHTS[right] ?? DEFAULT_MODULE_WEIGHT;
    return rightWeight - leftWeight || left.localeCompare(right);
  });

  for (const modulePath of ordered) {
    const target = loads.reduce(
      (best, load, index) => (load < (loads[best] ?? Infinity) ? index : best),
      0,
    );

    bins[target]?.push(taskForModule(modulePath));
    loads[target] = (loads[target] ?? 0) + (MODULE_WEIGHTS[modulePath] ?? DEFAULT_MODULE_WEIGHT);
  }

  return (bins[current - 1] ?? []).toSorted((left, right) => left.localeCompare(right));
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
