import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { type RunningEmulator } from "./emulator-process.mts";
import { isHeadlessEmulatorId, parseTestEmulatorOwnerPid } from "./emulators.mts";

export type DeviceFamily = "phone" | "tablet";

const COMMAND_TIMEOUT_MS = 10_000;

const FAMILY_TOKENS = {
  phone: ["phone", "pixel", "nexus_4", "nexus_5", "nexus_6", "handset", "mobile"],
  tablet: ["tablet", "pixel_c", "nexus_7", "nexus_9"],
} satisfies Record<DeviceFamily, readonly string[]>;

export function isAtdAvd(avdName: string): boolean {
  return /(?:^|[^a-z0-9])atd(?:$|[^a-z0-9])/iu.test(avdName);
}

function matchesFamily({ avdName, family }: { avdName: string; family: DeviceFamily }): boolean {
  if (isAtdAvd(avdName)) {
    return false;
  }

  const normalizedName = avdName.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "_");
  const isTablet = FAMILY_TOKENS.tablet.some((token) => normalizedName.includes(token));

  return family === "tablet"
    ? isTablet
    : !isTablet && FAMILY_TOKENS.phone.some((token) => normalizedName.includes(token));
}

export function selectTestAvd({
  avdName,
  installedAvds,
}: {
  avdName: string | undefined;
  installedAvds: readonly string[];
}): string {
  if (avdName) {
    if (installedAvds.includes(avdName)) {
      return avdName;
    }

    throw new Error(
      `AVD "${avdName}" is not installed. Installed AVDs: ${installedAvds.join(", ")}.`,
    );
  }

  const atdAvd = installedAvds
    .filter((installedAvd) => isAtdAvd(installedAvd))
    .toSorted((left, right) => right.localeCompare(left, undefined, { numeric: true }))[0];

  if (atdAvd) {
    return atdAvd;
  }

  const fallbackPhone = getAvdCandidates({ avdName: undefined, family: "phone", installedAvds })[0];

  if (!fallbackPhone) {
    throw new Error("No installed ATD or phone AVD is available for instrumented tests.");
  }

  return fallbackPhone;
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

export function selectInteractiveEmulator({
  avdName,
  claimedSerials,
  family,
  headless = false,
  installedAvds,
  lockedSerials = new Set(),
  runningEmulators,
}: {
  avdName: string | undefined;
  claimedSerials?: ReadonlySet<string>;
  family: DeviceFamily;
  headless?: boolean;
  installedAvds: readonly string[];
  lockedSerials?: ReadonlySet<string>;
  runningEmulators: readonly RunningEmulator[];
}): { avdName: string; serial: string | undefined } {
  const candidates = getAvdCandidates({ avdName, family, installedAvds });
  const defaultAvdName = candidates[0];

  if (!defaultAvdName) {
    throw new Error(`No installed ${family} AVD is available.`);
  }

  if (headless) {
    return { avdName: defaultAvdName, serial: undefined };
  }

  const resolvedClaims = claimedSerials ?? androidDeviceClaims();

  const reusable = runningEmulators.find(
    (emulator) =>
      candidates.includes(emulator.avdName) &&
      parseTestEmulatorOwnerPid(emulator.avdId) === undefined &&
      !isHeadlessEmulatorId(emulator.avdId) &&
      !resolvedClaims.has(emulator.serial.toLowerCase()) &&
      !lockedSerials.has(emulator.serial.toLowerCase()),
  );

  return { avdName: reusable?.avdName ?? defaultAvdName, serial: reusable?.serial };
}
