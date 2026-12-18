import { androidDeviceClaims } from "./android-device-claims.mts";
import { type RunningEmulator } from "./emulator-process.mts";
import { isHeadlessEmulatorId, parseTestEmulatorOwnerPid } from "./emulators.mts";

export type DeviceFamily = "phone" | "tablet";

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
