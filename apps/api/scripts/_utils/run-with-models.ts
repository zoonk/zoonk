import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  describeLocalSpend,
  localBranch,
  refuseLocalSpend,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";

const API_FOLDER = resolve(import.meta.dirname, "../..");

/**
 * Runs a folder's `.reread.ts` with real models and answers its exit code. One stopped halfway has
 * paid for nothing it can show, so what's left to spend is checked first.
 */
export function runWithModels({
  env,
  folder,
  forecastUsd,
}: {
  env: Record<string, string>;
  folder: string;
  forecastUsd: number;
}): number {
  const envFile = resolve(API_FOLDER, ".env");

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  const branch = localBranch();
  const refusal = refuseLocalSpend({ branch, needUsd: forecastUsd });

  if (refusal) {
    process.stderr.write(`${refusal}\n`);
    return 1;
  }

  process.stdout.write(`${describeLocalSpend({ branch })}\n`);

  const { status } = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.reread.config.mts", folder],
    { cwd: API_FOLDER, env: { ...process.env, ...env }, stdio: "inherit" },
  );

  return status ?? 1;
}
