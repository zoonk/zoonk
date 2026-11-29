import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const VARIABLE = "ZOONK_NO_AI_SPEND";

const GUARD = fileURLToPath(
  new URL("../../packages/ai/src/_utils/no-ai-spend.ts", import.meta.url),
);

/**
 * Loads the app's env files with the `@next/env` its own `next` uses, then asks the runtime guard,
 * in a child process so neither touches this process's environment.
 */
const PROBE = `
import { createRequire } from "node:module";
import { join } from "node:path";
const [directory, mode, guard] = process.argv.slice(1);
const next = createRequire(join(directory, "package.json")).resolve("next/package.json");
const { loadEnvConfig } = createRequire(next)("@next/env");
loadEnvConfig(directory, mode === "development", { error: () => {}, info: () => {} });
const { isAiSpendDisabled } = await import(guard);
process.stdout.write(String(isAiSpendDisabled()));
`;

function blocksApp({
  directory,
  environment,
  mode,
}: {
  directory: string;
  environment: NodeJS.ProcessEnv;
  mode: "development" | "production";
}): boolean {
  const probe = spawnSync(
    process.execPath,
    ["--input-type=module", "--eval", PROBE, directory, mode, GUARD],
    { encoding: "utf8", env: { ...environment, NODE_ENV: mode } },
  );

  if (probe.status !== 0) {
    throw new Error(`Couldn't read ${VARIABLE} for ${directory}: ${probe.stderr}`);
  }

  return probe.stdout === "true";
}

export function describePaidAi({
  apps,
  environment,
  mode,
}: {
  apps: { directory: string; name: string }[];
  environment: NodeJS.ProcessEnv;
  mode: "development" | "production";
}): string {
  const blocked = apps.filter((app) => blocksApp({ directory: app.directory, environment, mode }));

  if (blocked.length === 0) {
    return `Paid AI: on. Start with ${VARIABLE}=1 to block it.`;
  }

  const open = apps.filter((app) => !blocked.includes(app));

  if (open.length === 0) {
    return `Paid AI: blocked by ${VARIABLE}.`;
  }

  return `Paid AI: on in ${open.map((app) => app.name).join(", ")}; blocked by ${VARIABLE} in ${blocked.map((app) => app.name).join(", ")}.`;
}
