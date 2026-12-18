// The worktree sweep imports this file before a new worktree has dependencies, so it imports only from Node.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { arch, homedir, platform } from "node:os";
import path from "node:path";
import { parseElapsedMs } from "../../../scripts/dev/process-time.mts";
import { androidDeviceClaims } from "./android-device-claims.mts";

/** Long enough for any pause in someone's work; an emulator left this long belongs to a task that ended. */
const IDLE_EMULATOR_MS = 2 * 60 * 60 * 1000;

const SECOND_MS = 1000;
const HOUR_S = 60 * 60;

const COMMAND_TIMEOUT_MS = 10_000;
const DEFAULT_EMULATOR_CORES = 2;
const HEADLESS_EMULATOR_ID_PREFIX = "zoonk-headless-";
const TEST_EMULATOR_ID_PREFIX = "zoonk-test-";

export function getAndroidSdkDirectory(): string {
  const androidHome = process.env.ANDROID_HOME?.trim();

  if (androidHome) {
    return path.resolve(androidHome);
  }

  const androidSdkRoot = process.env.ANDROID_SDK_ROOT?.trim();

  if (androidSdkRoot) {
    return path.resolve(androidSdkRoot);
  }

  if (platform() === "win32") {
    const localAppData =
      process.env.LOCALAPPDATA?.trim() || path.join(homedir(), "AppData", "Local");

    return path.join(localAppData, "Android", "Sdk");
  }

  return platform() === "darwin"
    ? path.join(homedir(), "Library", "Android", "sdk")
    : path.join(homedir(), "Android", "Sdk");
}

/** The SDK's own adb, which a default macOS shell doesn't have on `PATH`. */
export function getAdbPath(sdk = getAndroidSdkDirectory()): string {
  return path.join(sdk, "platform-tools", platform() === "win32" ? "adb.exe" : "adb");
}

export function getEmulatorPath(sdk = getAndroidSdkDirectory()): string {
  return path.join(sdk, "emulator", platform() === "win32" ? "emulator.exe" : "emulator");
}

export function parseConnectedEmulator(line: string): { serial: string }[] {
  const [serial] = line.trim().split(/\s+/u);
  return serial?.startsWith("emulator-") ? [{ serial }] : [];
}

export function formatHeadlessEmulatorId(ownerPid = process.pid): string {
  return `${HEADLESS_EMULATOR_ID_PREFIX}${ownerPid}`;
}

export function isHeadlessEmulatorId(avdId: string | undefined): boolean {
  return /^zoonk-headless-\d+$/u.test(avdId?.trim() ?? "");
}

export function formatTestEmulatorId(ownerPid = process.pid): string {
  return `${TEST_EMULATOR_ID_PREFIX}${ownerPid}`;
}

export function parseTestEmulatorOwnerPid(avdId: string | undefined): number | undefined {
  const match = /^zoonk-test-(?<pid>\d+)$/u.exec(avdId?.trim() ?? "");
  return match?.groups?.pid ? Number(match.groups.pid) : undefined;
}

export function isProcessRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

function resolveGpuMode({
  environment,
  osArch,
  osPlatform,
}: {
  environment: Record<string, string | undefined>;
  osArch: NodeJS.Architecture;
  osPlatform: NodeJS.Platform;
}): string | undefined {
  const override = environment.ZOONK_EMULATOR_GPU?.trim();

  if (override) {
    return override;
  }

  // API 37's default `-gpu auto` silently falls back to CPU `lavapipe` + `swangle` on Apple Silicon;
  // `-gpu host` uses MoltenVK on Metal and cuts boot time and post-boot CPU sharply.
  return osPlatform === "darwin" && osArch === "arm64" ? "host" : undefined;
}

/**
 * Two emulator launch profiles from one boolean:
 * - Windowed (`headless: false`): writable userdata, `-no-snapstorage`, host audio & window intact.
 * - Headless (`headless: true`): `-read-only -no-snapshot-load -no-window -no-audio` so multiple
 *   agents and `make ui-test` can share one AVD simultaneously without write-lock collisions.
 */
export function emulatorLaunchArguments({
  avdName,
  environment = process.env,
  headless = false,
  id,
  osArch = arch(),
  osPlatform = platform(),
  reportConsolePort,
}: {
  avdName: string;
  environment?: Record<string, string | undefined>;
  headless?: boolean;
  id?: string;
  osArch?: NodeJS.Architecture;
  osPlatform?: NodeJS.Platform;
  reportConsolePort?: number;
}): string[] {
  const gpu = resolveGpuMode({ environment, osArch, osPlatform });

  return [
    "-avd",
    avdName,
    ...(headless
      ? ["-read-only", "-no-snapshot-load", "-no-window", "-no-audio"]
      : ["-no-snapstorage"]),
    "-no-boot-anim",
    "-no-metrics",
    "-cores",
    String(DEFAULT_EMULATOR_CORES),
    ...(gpu ? ["-gpu", gpu] : []),
    ...(id ? ["-id", id] : []),
    ...(reportConsolePort ? ["-report-console", `tcp:${reportConsolePort},max=30`] : []),
  ];
}

/**
 * How long ago someone last tapped the emulator or brought an app to the front, or nothing unless
 * both dumps are whole: `dumpsys` prints an error and still exits 0, and a missing list of recent
 * apps would hide an app opened since the last tap.
 */
export function getGuestIdleMs({
  power,
  recents,
}: {
  power: string;
  recents: string;
}): number | undefined {
  const touched = [
    ...power.matchAll(/mLastInteractivePowerHintTime=\d+ \((?<ms>\d+) ms ago\)/gu),
  ].map((match) => Number(match.groups?.ms));

  if (touched.length === 0 || !recents.includes("ACTIVITY MANAGER RECENT TASKS")) {
    return undefined;
  }

  const opened = [
    ...recents.matchAll(/lastActiveTime=\d+ \(inactive for (?<seconds>\d+)s\)/gu),
  ].map((match) => Number(match.groups?.seconds) * SECOND_MS);

  return Math.min(...touched, ...opened);
}

function run(command: string, args: string[]): string | undefined {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: COMMAND_TIMEOUT_MS });
  return result.status === 0 ? result.stdout : undefined;
}

export function getEmulatorId({
  adb,
  serial,
}: {
  adb: string;
  serial: string;
}): string | undefined {
  return (run(adb, ["-s", serial, "emu", "avd", "id"]) ?? "")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && line !== "OK" && !line.startsWith("KO:"));
}

/**
 * An emulator restored from a snapshot reports the activity saved with it, so a minute-old boot
 * can look idle for hours; time since its process started bounds that.
 */
function getIdleMs({ adb, serial }: { adb: string; serial: string }): number | undefined {
  const discovery = run(adb, ["-s", serial, "emu", "avd", "discoverypath"]) ?? "";
  const pid = /pid_(?<pid>\d+)\.ini/u.exec(discovery)?.groups?.pid;
  const elapsed = pid ? run("ps", ["-o", "etime=", "-p", pid]) : undefined;
  const running = elapsed ? parseElapsedMs(elapsed) : undefined;
  const power = run(adb, ["-s", serial, "shell", "dumpsys", "power"]);
  const recents = run(adb, ["-s", serial, "shell", "dumpsys", "activity", "recents"]);
  const guest = power && recents ? getGuestIdleMs({ power, recents }) : undefined;

  return running === undefined || guest === undefined ? undefined : Math.min(running, guest);
}

export function prepareEmulatorForLaunch({ adb, serial }: { adb: string; serial: string }): void {
  // An unknown key refreshes the sweep's idle timer on an awake emulator without changing the screen.
  run(adb, ["-s", serial, "shell", "input", "keyevent", "KEYCODE_UNKNOWN"]);

  const resets = [
    ["wm", "size", "reset"],
    ["wm", "density", "reset"],
    ["settings", "--user", "current", "put", "system", "font_scale", "1.0"],
  ];

  for (const reset of resets) {
    const args = ["-s", serial, "shell", ...reset];

    if (run(adb, args) === undefined) {
      throw new Error(
        `Couldn't restore the emulator's display defaults. Check adb ${args.join(" ")} and retry.`,
      );
    }
  }
}

/**
 * Shuts down disposable `zoonk-test-<pid>` emulators whose owning wrapper died (e.g. `SIGKILL`).
 */
export function reclaimOrphanedTestEmulators({
  adb = getAdbPath(),
  claimedSerials,
  dryRun,
  report,
}: {
  adb?: string;
  claimedSerials?: ReadonlySet<string>;
  dryRun: boolean;
  report: (line: string) => void;
}): void {
  if (!existsSync(adb)) {
    return;
  }

  const serials = (run(adb, ["devices"]) ?? "")
    .split(/\r?\n/u)
    .flatMap((line) => parseConnectedEmulator(line))
    .map(({ serial }) => serial)
    .filter((serial) => !claimedSerials?.has(serial.toLowerCase()));

  for (const serial of serials) {
    const ownerPid = parseTestEmulatorOwnerPid(getEmulatorId({ adb, serial }));

    if (ownerPid !== undefined && !isProcessRunning(ownerPid)) {
      if (dryRun) {
        report(`Would shut down orphaned test emulator ${serial} (owner PID ${ownerPid})`);
      } else if (run(adb, ["-s", serial, "emu", "kill"]) === undefined) {
        report(`Couldn't shut down orphaned test emulator ${serial} (owner PID ${ownerPid})`);
      } else {
        report(`Shut down orphaned test emulator ${serial} (owner PID ${ownerPid})`);
      }
    }
  }
}

/**
 * Shuts down each unclaimed emulator nobody tapped or opened an app on for `IDLE_EMULATOR_MS`. An
 * idle emulator can keep a CPU core busy, and agents leave theirs running for days.
 */
export function shutDownIdleEmulators({
  claimedSerials,
  dryRun,
  report,
}: {
  claimedSerials?: ReadonlySet<string>;
  dryRun: boolean;
  report: (line: string) => void;
}): void {
  const adb = getAdbPath();

  if (!existsSync(adb)) {
    return;
  }

  let claims = claimedSerials;

  if (claims === undefined) {
    try {
      claims = androidDeviceClaims();
    } catch (error) {
      report(
        `Skipped emulator reclamation: could not read agent-device claims (${error instanceof Error ? error.message : String(error)}).`,
      );

      return;
    }
  }

  reclaimOrphanedTestEmulators({ adb, claimedSerials: claims, dryRun, report });

  const serials = (run(adb, ["devices"]) ?? "")
    .split(/\r?\n/u)
    .flatMap((line) => parseConnectedEmulator(line))
    .map(({ serial }) => serial)
    .filter((serial) => !claims.has(serial.toLowerCase()));

  for (const serial of serials) {
    const idle = getIdleMs({ adb, serial });

    if (idle !== undefined && idle >= IDLE_EMULATOR_MS) {
      const hours = (idle / (HOUR_S * SECOND_MS)).toFixed(1);

      if (dryRun) {
        report(`Would shut down ${serial}, unused for ${hours} h`);
      } else if (run(adb, ["-s", serial, "emu", "kill"]) === undefined) {
        report(`Couldn't shut down ${serial}, unused for ${hours} h`);
      } else {
        report(`Shut down ${serial}, unused for ${hours} h`);
      }
    }
  }
}
