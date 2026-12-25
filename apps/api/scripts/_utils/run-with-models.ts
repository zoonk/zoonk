import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  checkLocalBudget,
  formatUsd,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";

const API_FOLDER = resolve(import.meta.dirname, "../..");

/**
 * Runs a folder's `.reread.ts` with real models and answers its exit code. One the budget stops
 * halfway has paid for nothing it can show, so the budget is checked first.
 */
export async function runWithModels({
  env,
  folder,
  forecastUsd,
  usually = "",
}: {
  env: Record<string, string>;
  folder: string;
  forecastUsd: number;
  /** What most runs cost, where that's far from the forecast. */
  usually?: string;
}): Promise<number> {
  const envFile = resolve(API_FOLDER, ".env");

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  process.stdout.write(`Forecast: up to ${formatUsd(forecastUsd)}${usually}.\n`);
  const overBudget = await checkLocalBudget({ needUsd: forecastUsd });

  if (overBudget) {
    process.stderr.write(`${overBudget}\n`);
    return 1;
  }

  const { status } = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.reread.config.mts", folder],
    { cwd: API_FOLDER, env: { ...process.env, ...env }, stdio: "inherit" },
  );

  return status ?? 1;
}
