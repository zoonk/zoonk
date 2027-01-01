import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  describeLocalSpend,
  localBranch,
  refuseLocalSpend,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";
import { runForegroundCommand } from "../../../../scripts/dev/process.mts";

const API_FOLDER = resolve(import.meta.dirname, "../..");

/**
 * Runs a folder's `.reread.ts` with real models and answers its exit code. One stopped halfway has
 * paid for nothing it can show, so what's left to spend is checked first.
 */
export async function runWithModels({
  env,
  folder,
  forecastUsd,
}: {
  /** Asked once there's money for the run. What it writes in `scratch` goes when the run ends. */
  env: (scratch: string) => Record<string, string>;
  folder: string;
  forecastUsd: number;
}): Promise<number> {
  const branch = localBranch();
  const refusal = refuseLocalSpend({ branch, needUsd: forecastUsd });

  if (refusal) {
    process.stderr.write(`${refusal}\n`);
    return 1;
  }

  process.stdout.write(`${describeLocalSpend({ branch })}\n`);

  const scratch = mkdtempSync(join(tmpdir(), "with-models-"));

  try {
    const { code } = await runForegroundCommand({
      args: ["exec", "vitest", "run", "--config", "vitest.reread.config.mts", folder],
      command: "pnpm",
      currentDirectory: API_FOLDER,
      environment: { ...process.env, ...env(scratch) },
    });

    return code ?? 1;
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}
