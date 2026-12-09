import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { availableParallelism, homedir, loadavg } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  type AndroidToolchain,
  type RunningEmulator,
  countConnectedEmulators,
} from "./emulator-process.mts";
import { parseTestEmulatorOwnerPid } from "./emulators.mts";

export type DeviceFamily = "phone" | "tablet";

const BUSY_MAX_EMULATORS = 2;
const QUIET_MAX_EMULATORS = 4;
const COMMAND_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 2000;
const REPORT_INTERVAL_MS = 30_000;
const MAX_WAIT_MS = 600_000;

const FAMILY_TOKENS = {
  phone: ["phone", "pixel", "nexus_4", "nexus_5", "nexus_6", "handset", "mobile"],
  tablet: ["tablet", "pixel_c", "nexus_7", "nexus_9"],
} satisfies Record<DeviceFamily, readonly string[]>;

function matchesFamily({ avdName, family }: { avdName: string; family: DeviceFamily }): boolean {
  const normalizedName = avdName.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "_");
  const isTablet = FAMILY_TOKENS.tablet.some((token) => normalizedName.includes(token));

  return family === "tablet"
    ? isTablet
    : !isTablet && FAMILY_TOKENS.phone.some((token) => normalizedName.includes(token));
}

export function getAvdCandidates({
  avdName,
  family,
  installedAvds,
}: {
  avdName: string | undefined;
  family: DeviceFamily;
  installedAvds: readonly string[];
}): string[] {
  if (avdName) {
    if (installedAvds.includes(avdName)) {
      return [avdName];
    }

    throw new Error(
      `AVD "${avdName}" is not installed. Installed AVDs: ${installedAvds.join(", ")}.`,
    );
  }

  const candidates = installedAvds.filter((installedAvd) =>
    matchesFamily({ avdName: installedAvd, family }),
  );

  if (candidates.length === 0) {
    throw new Error(
      `No installed ${family} AVD matched the expected tokens (${FAMILY_TOKENS[family].join(", ")}). Installed AVDs: ${installedAvds.join(", ")}. Pass an exact AVD name as the second argument to use a custom name.`,
    );
  }

  return candidates;
}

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
  try {
    const parsed: unknown = JSON.parse(rawJson);

    if (!isRecord(parsed) || parsed.success !== true || !isRecord(parsed.data)) {
      return new Set();
    }

    const { devices } = parsed.data;

    if (!Array.isArray(devices)) {
      return new Set();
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
  } catch {
    return new Set();
  }
}

function androidDeviceClaims(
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

  return result.status === 0 ? parseClaimedSerials(result.stdout) : new Set();
}

export function selectInteractiveEmulator({
  avdName,
  claimedSerials = androidDeviceClaims(),
  family,
  installedAvds,
  runningEmulators,
}: {
  avdName: string | undefined;
  claimedSerials?: ReadonlySet<string>;
  family: DeviceFamily;
  installedAvds: readonly string[];
  runningEmulators: readonly RunningEmulator[];
}): { avdName: string; serial: string | undefined } {
  const candidates = getAvdCandidates({ avdName, family, installedAvds });

  const reusable = runningEmulators.find(
    (emulator) =>
      candidates.includes(emulator.avdName) &&
      parseTestEmulatorOwnerPid(emulator.avdId) === undefined &&
      !claimedSerials.has(emulator.serial.toLowerCase()),
  );

  const selectedAvdName = reusable?.avdName ?? candidates[0];

  if (!selectedAvdName) {
    throw new Error(`No installed ${family} AVD is available.`);
  }

  return { avdName: selectedAvdName, serial: reusable?.serial };
}

export function getMaxRunningEmulators({
  cpus = availableParallelism(),
  loadAverage = loadavg()[0] ?? Number.POSITIVE_INFINITY,
}: { cpus?: number; loadAverage?: number } = {}): number {
  return loadAverage < cpus ? QUIET_MAX_EMULATORS : BUSY_MAX_EMULATORS;
}

export async function waitForEmulatorCapacity({
  adbPath,
  environment,
}: Pick<AndroidToolchain, "adbPath" | "environment">): Promise<void> {
  const deadline = Date.now() + MAX_WAIT_MS;
  let lastReported = 0;

  while (Date.now() < deadline) {
    const running = countConnectedEmulators({ adbPath, environment });
    const limit = getMaxRunningEmulators();

    if (running < limit) {
      return;
    }

    if (Date.now() - lastReported >= REPORT_INTERVAL_MS) {
      lastReported = Date.now();
      process.stderr.write(`Waiting for an Android emulator slot (${running}/${limit} running).\n`);
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until a running emulator exits
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error("Timed out waiting for a free Android emulator slot.");
}
