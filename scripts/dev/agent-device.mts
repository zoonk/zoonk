// The worktree sweep loads this file before a new worktree has dependencies, so nothing here may
// come from node_modules.
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const COMMAND_TIMEOUT_MS = 10_000;

export type DeviceClaim = {
  acquirable: boolean;
  blockedBy?: string;
  device: { id: string };
  owner?: { pid?: number; session?: string; stateDir?: string; workspace?: string };
};

function installedAgentDevice(): string | undefined {
  const directory = path.join(homedir(), ".t3", "tools", "agent-device");
  const binaries = globSync("*/node_modules/.bin/agent-device", { cwd: directory });

  const latest = binaries.toSorted((first, second) =>
    second.localeCompare(first, "en", { numeric: true }),
  )[0];

  return latest ? path.join(directory, latest) : undefined;
}

/** The devices agent-device sessions hold. Throws when it can't tell, so nobody takes a held one. */
export function readDeviceClaims({
  environment = process.env,
  platform,
}: {
  environment?: Record<string, string | undefined>;
  platform: "android" | "ios";
}): DeviceClaim[] {
  if (environment.CI) {
    return [];
  }

  const binary = environment.AGENT_DEVICE_BIN || "agent-device";
  const args = ["device", "status", "--platform", platform, "--json"];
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
      return [];
    }

    result = spawnSync(bundled, args, options);
  }

  if (result.status !== 0) {
    throw new Error(
      `Could not check agent-device ownership. Run \`agent-device device status --platform ${platform} --json\` before using a device.`,
    );
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The installed CLI owns this JSON response.
  const status = JSON.parse(result.stdout) as {
    data?: { devices?: DeviceClaim[] };
    success?: boolean;
  };

  if (!status.success || !Array.isArray(status.data?.devices)) {
    throw new Error("agent-device returned an unexpected device status.");
  }

  return status.data.devices.filter(({ acquirable }) => !acquirable);
}
