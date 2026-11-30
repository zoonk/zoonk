import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { RouteStore } from "portless";
import { getPortlessEnvironment } from "./config.mts";
import { getPnpmCommand } from "./process.mts";
import { startProxy } from "./proxy.mts";

export function prunePortless({
  currentDirectory,
  environment,
}: {
  currentDirectory: string;
  environment: NodeJS.ProcessEnv;
}): void {
  const pnpm = getPnpmCommand(environment);

  execFileSync(pnpm.command, [...pnpm.args, "exec", "portless", "prune"], {
    cwd: currentDirectory,
    env: environment,
    stdio: "inherit",
  });

  const state = new RouteStore(String(environment.PORTLESS_STATE_DIR));

  // Apps still running need their proxy back; with none left, `pnpm dev` starts it when it's needed.
  if (state.loadRoutes().some(({ pid }) => pid !== 0)) {
    startProxy({ currentDirectory, environment });
  }
}

if (import.meta.main) {
  for (const lanMode of [false, true]) {
    prunePortless({
      currentDirectory: process.cwd(),
      environment: {
        ...process.env,
        ...getPortlessEnvironment({ homeDirectory: homedir(), lanMode }),
      },
    });
  }
}
