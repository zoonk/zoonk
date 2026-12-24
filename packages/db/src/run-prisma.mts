import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);

/** Runs a script from this package's folder. A failure ends the process with the script's own exit code. */
export function runNode(args: string[]): void {
  const { status } = spawnSync(process.execPath, args, {
    cwd: join(import.meta.dirname, ".."),
    env: process.env,
    stdio: "inherit",
  });

  if (status !== 0) {
    // oxlint-disable-next-line unicorn/no-process-exit -- The script already printed what failed; a stack of ours would bury it.
    process.exit(status ?? 1);
  }
}

export function runPrisma(args: string[], command = "prisma"): void {
  const manifest = require.resolve(`${command}/package.json`);
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- An installed package's manifest.
  const { bin }: { bin: Record<string, string> } = JSON.parse(readFileSync(manifest, "utf8"));
  const [script = ""] = Object.values(bin);
  runNode([join(dirname(manifest), script), ...args]);
}
