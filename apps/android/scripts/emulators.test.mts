import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emulatorLaunchArguments,
  formatTestEmulatorId,
  getGuestIdleMs,
  parseTestEmulatorOwnerPid,
  prepareEmulatorForLaunch,
  reclaimOrphanedTestEmulators,
  shutDownIdleEmulators,
} from "./emulators.mts";

const adb = vi.hoisted(() =>
  vi.fn<(file: string, args: string[]) => { status: number; stdout: string }>(),
);

vi.mock("node:child_process", () => ({ spawnSync: adb }));

const SECOND_MS = 1000;
const RECENTS_HEADER = "ACTIVITY MANAGER RECENT TASKS (dumpsys activity recents)";

describe("preparing an emulator for launch", () => {
  const serial = "emulator-5556";
  const device = { adb: "/sdk/platform-tools/adb", serial };

  beforeEach(() => {
    adb.mockReset();
    adb.mockReturnValue({ status: 0, stdout: "" });
  });

  it("restores the selected emulator's default size, density and font scale", () => {
    prepareEmulatorForLaunch(device);

    expect(adb.mock.calls.map(([, args]) => args)).toStrictEqual([
      ["-s", serial, "shell", "input", "keyevent", "KEYCODE_UNKNOWN"],
      ["-s", serial, "shell", "wm", "size", "reset"],
      ["-s", serial, "shell", "wm", "density", "reset"],
      [
        "-s",
        serial,
        "shell",
        "settings",
        "--user",
        "current",
        "put",
        "system",
        "font_scale",
        "1.0",
      ],
    ]);
  });

  it("reports the failed reset command and stops preparing the device", () => {
    adb
      .mockReturnValueOnce({ status: 0, stdout: "" })
      .mockReturnValueOnce({ status: 1, stdout: "" });

    expect(() => prepareEmulatorForLaunch(device)).toThrow(
      "adb -s emulator-5556 shell wm size reset",
    );

    expect(adb).toHaveBeenCalledTimes(2);
  });
});

describe(getGuestIdleMs, () => {
  it("takes the latest of a tap and an app coming to the front", () => {
    const tappedMs = 5139;
    const openedSeconds = 4;

    const power = `
  mWakefulness=Awake
  mLastInteractivePowerHintTime=131506 (${tappedMs} ms ago)
 mLastUserActivityTime(excludingAttention)=131506`;

    const recents = `${RECENTS_HEADER}
    id=233 userId=0 hasTask=true lastActiveTime=131550
    lastActiveTime=131550 (inactive for ${openedSeconds}s)
    lastActiveTime=99845 (inactive for 36s)`;

    expect(getGuestIdleMs({ power, recents })).toBe(openedSeconds * SECOND_MS);
  });

  it("reads hours of idleness on Android 14", () => {
    const tappedMs = 8_994_191;

    const power = `  mLastInteractivePowerHintTime=577833678 (${tappedMs} ms ago)`;
    const recents = `${RECENTS_HEADER}\n    lastActiveTime=577829583 (inactive for 8998s)`;

    expect(getGuestIdleMs({ power, recents })).toBe(tappedMs);
  });

  it("counts from the last tap when no app was opened since boot", () => {
    const tappedMs = 30_000;
    const power = `  mLastInteractivePowerHintTime=1 (${tappedMs} ms ago)`;

    expect(getGuestIdleMs({ power, recents: RECENTS_HEADER })).toBe(tappedMs);
  });

  it("knows nothing unless both dumps are whole", () => {
    const power = "  mLastInteractivePowerHintTime=1 (8000000 ms ago)";

    expect(
      getGuestIdleMs({ power: "Can't find service: power", recents: RECENTS_HEADER }),
    ).toBeUndefined();

    expect(getGuestIdleMs({ power, recents: "Can't find service: activity" })).toBeUndefined();
  });
});

describe(emulatorLaunchArguments, () => {
  it("uses -gpu host and -no-snapstorage on Apple Silicon windowed boots", () => {
    expect(
      emulatorLaunchArguments({
        avdName: "Medium_Phone",
        environment: {},
        headless: false,
        osArch: "arm64",
        osPlatform: "darwin",
      }),
    ).toStrictEqual([
      "-avd",
      "Medium_Phone",
      "-no-snapstorage",
      "-no-boot-anim",
      "-no-metrics",
      "-cores",
      "2",
      "-gpu",
      "host",
    ]);
  });

  it("uses -read-only headless profile with -id and -report-console for headless & test boots", () => {
    expect(
      emulatorLaunchArguments({
        avdName: "Medium_Phone",
        environment: {},
        headless: true,
        id: formatTestEmulatorId(4242),
        osArch: "arm64",
        osPlatform: "darwin",
        reportConsolePort: 61_234,
      }),
    ).toStrictEqual([
      "-avd",
      "Medium_Phone",
      "-read-only",
      "-no-snapshot-load",
      "-no-window",
      "-no-audio",
      "-no-boot-anim",
      "-no-metrics",
      "-cores",
      "2",
      "-gpu",
      "host",
      "-id",
      "zoonk-test-4242",
      "-report-console",
      "tcp:61234,max=30",
    ]);
  });

  it("omits -gpu on non-Apple-Silicon platforms unless ZOONK_EMULATOR_GPU is set", () => {
    expect(
      emulatorLaunchArguments({
        avdName: "Medium_Phone",
        environment: {},
        osArch: "x64",
        osPlatform: "linux",
      }),
    ).not.toContain("-gpu");

    expect(
      emulatorLaunchArguments({
        avdName: "Medium_Phone",
        environment: { ZOONK_EMULATOR_GPU: "auto" },
        osArch: "arm64",
        osPlatform: "darwin",
      }),
    ).toContain("auto");
  });
});

describe(reclaimOrphanedTestEmulators, () => {
  const temporaryDirectories: string[] = [];

  afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { force: true, recursive: true });
    }
  });

  it("kills only zoonk-test-<pid> emulators whose owner PID is no longer alive", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "zoonk-emulators-"));
    temporaryDirectories.push(directory);
    const fakeAdb = path.join(directory, "adb");
    writeFileSync(fakeAdb, "");
    const reports: string[] = [];

    expect(parseTestEmulatorOwnerPid("zoonk-test-4242")).toBe(4242);
    expect(parseTestEmulatorOwnerPid("Medium_Phone")).toBeUndefined();

    adb.mockImplementation((_file, args) => {
      if (args[0] === "devices") {
        return {
          status: 0,
          stdout:
            "List of devices attached\nemulator-5554\tdevice\nemulator-5556\tdevice\nemulator-5558\tdevice\n",
        };
      }

      if (args[1] === "emulator-5554" && args[4] === "id") {
        return { status: 0, stdout: "zoonk-test-99999999\nOK\n" };
      }

      if (args[1] === "emulator-5556" && args[4] === "id") {
        return { status: 0, stdout: `zoonk-test-${process.pid}\nOK\n` };
      }

      if (args[1] === "emulator-5558" && args[4] === "id") {
        return { status: 0, stdout: "Medium_Phone\nOK\n" };
      }

      return { status: 0, stdout: "OK\n" };
    });

    reclaimOrphanedTestEmulators({
      adb: fakeAdb,
      dryRun: false,
      report: (line) => {
        reports.push(line);
      },
    });

    expect(reports).toStrictEqual([
      "Shut down orphaned test emulator emulator-5554 (owner PID 99999999)",
    ]);
  });
});

describe(shutDownIdleEmulators, () => {
  const originalAndroidHome = process.env.ANDROID_HOME;
  const temporaryDirectories: string[] = [];

  afterEach(() => {
    if (originalAndroidHome === undefined) {
      delete process.env.ANDROID_HOME;
    } else {
      process.env.ANDROID_HOME = originalAndroidHome;
    }

    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { force: true, recursive: true });
    }
  });

  it("skips emulators claimed by agent-device even when idle", () => {
    const sdk = mkdtempSync(path.join(tmpdir(), "zoonk-sdk-"));
    temporaryDirectories.push(sdk);
    const platformTools = path.join(sdk, "platform-tools");
    const fakeAdb = path.join(platformTools, process.platform === "win32" ? "adb.exe" : "adb");
    mkdirSync(platformTools, { recursive: true });
    writeFileSync(fakeAdb, "");
    process.env.ANDROID_HOME = sdk;

    const reports: string[] = [];

    adb.mockImplementation((command, args) => {
      if (command === "ps") {
        return { status: 0, stdout: "03:00:00\n" };
      }

      if (args[0] === "devices") {
        return {
          status: 0,
          stdout: "List of devices attached\nemulator-5554\tdevice\nemulator-5556\tdevice\n",
        };
      }

      if (args[4] === "id") {
        // Claimed emulator has an orphaned test-wrapper ID and must still stay untouched.
        return {
          status: 0,
          stdout: args[1] === "emulator-5554" ? "zoonk-test-999999\nOK\n" : "Medium_Phone\nOK\n",
        };
      }

      if (args[4] === "discoverypath") {
        return { status: 0, stdout: "/tmp/pid_1234.ini\nOK\n" };
      }

      if (args[3] === "dumpsys" && args[4] === "power") {
        return { status: 0, stdout: "mLastInteractivePowerHintTime=1 (9000000 ms ago)\n" };
      }

      if (args[3] === "dumpsys" && args[4] === "activity") {
        return { status: 0, stdout: `${RECENTS_HEADER}\nlastActiveTime=1 (inactive for 9000s)\n` };
      }

      return { status: 0, stdout: "OK\n" };
    });

    shutDownIdleEmulators({
      claimedSerials: new Set(["emulator-5554"]),
      dryRun: true,
      report: (line) => {
        reports.push(line);
      },
    });

    expect(reports).toStrictEqual(["Would shut down emulator-5556, unused for 2.5 h"]);
  });
});
