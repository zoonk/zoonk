import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { RouteStore } from "portless";
import { getPortlessEnvironment } from "./config.mts";
import { getPnpmCommand } from "./process.mts";

export function prunePortless({
  currentDirectory,
  environment,
}: {
  currentDirectory: string;
  environment: NodeJS.ProcessEnv;
}): void {
  const pnpm = getPnpmCommand(environment);

  const portless = (...args: string[]) =>
    execFileSync(pnpm.command, [...pnpm.args, "exec", "portless", ...args], {
      cwd: currentDirectory,
      env: environment,
      stdio: "inherit",
    });

  portless("prune");

  const state = new RouteStore(String(environment.PORTLESS_STATE_DIR));

  if (existsSync(state.portFilePath) || state.loadRoutes().some(({ pid }) => pid !== 0)) {
    const flags = environment.PORTLESS_LAN === "1" ? ["--skip-trust"] : [];
    portless("proxy", "start", ...flags);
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
