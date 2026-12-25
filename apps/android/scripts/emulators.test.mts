import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getGuestIdleMs, parseTestEmulatorOwnerPid, shutDownIdleEmulators } from "./emulators.mts";

const adb = vi.hoisted(() =>
  vi.fn<(file: string, args: string[]) => { status: number; stdout: string }>(),
);

vi.mock("node:child_process", () => ({ spawnSync: adb }));

const SECOND_MS = 1000;
const RECENTS_HEADER = "ACTIVITY MANAGER RECENT TASKS (dumpsys activity recents)";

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

  function useFakeSdk() {
    const sdk = mkdtempSync(path.join(tmpdir(), "zoonk-sdk-"));
    temporaryDirectories.push(sdk);
    const platformTools = path.join(sdk, "platform-tools");
    const fakeAdb = path.join(platformTools, process.platform === "win32" ? "adb.exe" : "adb");
    mkdirSync(platformTools, { recursive: true });
    writeFileSync(fakeAdb, "");
    process.env.ANDROID_HOME = sdk;
  }

  it("shuts down only zoonk-test-<pid> emulators whose owner PID is no longer alive", () => {
    useFakeSdk();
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

    shutDownIdleEmulators({
      claimedSerials: new Set(),
      dryRun: false,
      report: (line) => {
        reports.push(line);
      },
    });

    expect(reports).toStrictEqual([
      "Shut down orphaned test emulator emulator-5554 (owner PID 99999999)",
    ]);
  });

  it("skips emulators claimed by agent-device even when idle", () => {
    useFakeSdk();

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
