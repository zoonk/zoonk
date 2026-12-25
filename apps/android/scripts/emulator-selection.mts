import { type RunningEmulator } from "./emulator-process.mts";
import { isHeadlessEmulatorId, parseTestEmulatorOwnerPid } from "./emulators.mts";

export type DeviceFamily = "phone" | "tablet";

const FAMILY_TOKENS = {
  phone: ["phone", "pixel", "nexus_4", "nexus_5", "nexus_6", "handset", "mobile"],
  tablet: ["tablet", "pixel_c", "nexus_7", "nexus_9"],
} satisfies Record<DeviceFamily, readonly string[]>;

function isAtdAvd(avdName: string): boolean {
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
  const atdAvd = avdName
    ? undefined
    : installedAvds
        .filter((installedAvd) => isAtdAvd(installedAvd))
        .toSorted((left, right) => right.localeCompare(left, undefined, { numeric: true }))[0];

  return atdAvd ?? getAvdCandidates({ avdName, family: "phone", installedAvds })[0];
}

export function getAvdCandidates({
  avdName,
  family,
  installedAvds,
}: {
  avdName: string | undefined;
  family: DeviceFamily;
  installedAvds: readonly string[];
}): [string, ...string[]] {
  if (avdName) {
    if (installedAvds.includes(avdName)) {
      return [avdName];
    }

    throw new Error(
      `AVD "${avdName}" is not installed. Installed AVDs: ${installedAvds.join(", ")}.`,
    );
  }

  const [first, ...others] = installedAvds.filter((installedAvd) =>
    matchesFamily({ avdName: installedAvd, family }),
  );

  if (first === undefined) {
    throw new Error(
      `No installed ${family} AVD matched the expected tokens (${FAMILY_TOKENS[family].join(", ")}). Installed AVDs: ${installedAvds.join(", ")}. Pass an exact AVD name as the second argument to use a custom name.`,
    );
  }

  return [first, ...others];
}

export function selectInteractiveEmulator({
  avdName,
  claimedSerials,
  family,
  installedAvds,
  lockedSerials = new Set(),
  runningEmulators,
}: {
  avdName: string | undefined;
  claimedSerials: ReadonlySet<string>;
  family: DeviceFamily;
  installedAvds: readonly string[];
  lockedSerials?: ReadonlySet<string>;
  runningEmulators: readonly RunningEmulator[];
}): { avdName: string; serial: string | undefined } {
  const candidates = getAvdCandidates({ avdName, family, installedAvds });

  const reusable = runningEmulators.find(
    (emulator) =>
      candidates.includes(emulator.avdName) &&
      parseTestEmulatorOwnerPid(emulator.avdId) === undefined &&
      !isHeadlessEmulatorId(emulator.avdId) &&
      !claimedSerials.has(emulator.serial.toLowerCase()) &&
      !lockedSerials.has(emulator.serial.toLowerCase()),
  );

  return { avdName: reusable?.avdName ?? candidates[0], serial: reusable?.serial };
}
