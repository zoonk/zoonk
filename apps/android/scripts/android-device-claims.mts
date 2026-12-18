// Imported transitively by scripts/worktree/sweep.mts before node_modules exist, so nothing here
// may come from node_modules.
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const COMMAND_TIMEOUT_MS = 10_000;

function installedAgentDevice(): string | undefined {
  const directory = path.join(homedir(), ".t3", "tools", "agent-device");

  if (!existsSync(directory)) {
    return undefined;
  }

  const binaries = globSync("*/node_modules/.bin/agent-device", { cwd: directory });

  const latest = binaries.toSorted((first, second) =>
    second.localeCompare(first, "en", { numeric: true }),
  )[0];

  return latest ? path.join(directory, latest) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseClaimedSerials(rawJson: string): Set<string> {
  const parsed: unknown = JSON.parse(rawJson);

  if (!isRecord(parsed) || parsed.success !== true || !isRecord(parsed.data)) {
    throw new Error("agent-device returned an unexpected Android device status.");
  }

  const { devices } = parsed.data;

  if (!Array.isArray(devices)) {
    throw new TypeError("agent-device returned an unexpected Android device status.");
  }

  const claimed = new Set<string>();

  for (const entry of devices) {
    if (isRecord(entry) && entry.acquirable === false && isRecord(entry.device)) {
      const { id } = entry.device;

      if (typeof id === "string") {
        claimed.add(id.toLowerCase());
      }
    }
  }

  return claimed;
}

export function androidDeviceClaims(
  environment: Record<string, string | undefined> = process.env,
): Set<string> {
  if (environment.CI) {
    return new Set();
  }

  const binary = environment.AGENT_DEVICE_BIN || "agent-device";
  const args = ["device", "status", "--platform", "android", "--json"];
  const options = { encoding: "utf8", timeout: COMMAND_TIMEOUT_MS } as const;
  let result = spawnSync(binary, args, options);

  if (
    result.error &&
    "code" in result.error &&
    result.error.code === "ENOENT" &&
    binary === "agent-device"
  ) {
    const bundled = installedAgentDevice();

    if (!bundled) {
      return new Set();
    }

    result = spawnSync(bundled, args, options);
  }

  if (result.status !== 0) {
    throw new Error(
      "Could not check agent-device ownership. Run `agent-device device status --platform android --json` before reusing an emulator.",
    );
  }

  return parseClaimedSerials(result.stdout);
}
