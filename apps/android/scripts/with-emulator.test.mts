import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startConsolePortListener } from "./console-port-listener.mts";
import { claimEmulatorBootSlot, getMaxRunningEmulators } from "./emulator-locks.mts";
import { androidDeviceClaims, selectInteractiveEmulator } from "./emulator-selection.mts";
import {
  buildGradleCommand,
  filterPrebuildGradleArgs,
  isDryRunGradleArgs,
  parseUiTestOptions,
} from "./gradle-command.mts";
import { parseCliOptions } from "./run-emulator.mts";

describe(selectInteractiveEmulator, () => {
  it("excludes test, headless, claimed, and locked emulators, and never reuses on headless", () => {
    const selection = selectInteractiveEmulator({
      avdName: undefined,
      claimedSerials: new Set(["emulator-5554"]),
      family: "phone",
      installedAvds: ["Medium_Phone", "Pixel_Tablet"],
      lockedSerials: new Set(["emulator-5560"]),
      runningEmulators: [
        { avdId: "Medium_Phone", avdName: "Medium_Phone", serial: "emulator-5554" },
        { avdId: "zoonk-test-4242", avdName: "Medium_Phone", serial: "emulator-5556" },
        { avdId: "zoonk-headless-4243", avdName: "Medium_Phone", serial: "emulator-5558" },
        { avdId: "Medium_Phone", avdName: "Medium_Phone", serial: "emulator-5560" },
      ],
    });

    expect(selection).toStrictEqual({ avdName: "Medium_Phone", serial: undefined });

    const reusable = selectInteractiveEmulator({
      avdName: undefined,
      claimedSerials: new Set(["emulator-5554"]),
      family: "phone",
      installedAvds: ["Medium_Phone", "Pixel_Tablet"],
      runningEmulators: [
        { avdId: "zoonk-test-4242", avdName: "Medium_Phone", serial: "emulator-5556" },
        { avdId: "zoonk-headless-4243", avdName: "Medium_Phone", serial: "emulator-5558" },
        { avdId: "Medium_Phone", avdName: "Medium_Phone", serial: "emulator-5562" },
      ],
    });

    expect(reusable).toStrictEqual({ avdName: "Medium_Phone", serial: "emulator-5562" });

    const headless = selectInteractiveEmulator({
      avdName: undefined,
      claimedSerials: new Set(),
      family: "phone",
      headless: true,
      installedAvds: ["Medium_Phone"],
      runningEmulators: [
        { avdId: "Medium_Phone", avdName: "Medium_Phone", serial: "emulator-5562" },
      ],
    });

    expect(headless).toStrictEqual({ avdName: "Medium_Phone", serial: undefined });
  });
});

describe(androidDeviceClaims, () => {
  it("fails closed when an installed agent-device binary exits non-zero", () => {
    expect(() => androidDeviceClaims({ AGENT_DEVICE_BIN: "false" })).toThrow(
      /Could not check agent-device ownership/u,
    );
  });
});

describe(claimEmulatorBootSlot, () => {
  it("reserves the final emulator slot atomically so two boots cannot overshoot the limit", async () => {
    if (process.platform !== "darwin") {
      return;
    }

    const lockDirectory = mkdtempSync(path.join(tmpdir(), "zoonk-emu-slots-"));

    try {
      const first = await claimEmulatorBootSlot({
        countRunning: () => 1,
        getLimit: () => 2,
        lockDirectory,
        maxWaitMs: 200,
        pollIntervalMs: 20,
      });

      await expect(
        claimEmulatorBootSlot({
          countRunning: () => 1,
          getLimit: () => 2,
          lockDirectory,
          maxWaitMs: 80,
          pollIntervalMs: 20,
        }),
      ).rejects.toThrow(/Timed out waiting for a free Android emulator slot/u);

      first.release();

      const second = await claimEmulatorBootSlot({
        countRunning: () => 1,
        getLimit: () => 2,
        lockDirectory,
        maxWaitMs: 200,
        pollIntervalMs: 20,
      });

      second.release();
    } finally {
      rmSync(lockDirectory, { force: true, recursive: true });
    }
  });
});

describe(getMaxRunningEmulators, () => {
  it("caps at 2 when busy and 4 when quiet", () => {
    expect(getMaxRunningEmulators({ cpus: 16, loadAverage: 20 })).toBe(2);
    expect(getMaxRunningEmulators({ cpus: 16, loadAverage: 8 })).toBe(4);
  });
});

describe(buildGradleCommand, () => {
  it("injects --max-workers=4 locally, wraps .bat on Windows, and stays untouched on CI", () => {
    expect(
      buildGradleCommand({
        args: [":app:assembleDebug"],
        command: "./gradlew",
        environment: {},
        osPlatform: "darwin",
      }),
    ).toStrictEqual({ args: ["--max-workers=4", ":app:assembleDebug"], command: "./gradlew" });

    expect(
      buildGradleCommand({
        args: [":app:assembleDebug"],
        command: String.raw`C:\zoonk repo\gradlew.bat`,
        environment: { ComSpec: String.raw`C:\Windows\System32\cmd.exe` },
        osPlatform: "win32",
      }),
    ).toStrictEqual({
      args: [
        "/d",
        "/s",
        "/c",
        String.raw`"C:\zoonk repo\gradlew.bat" --max-workers=4 :app:assembleDebug`,
      ],
      command: String.raw`C:\Windows\System32\cmd.exe`,
    });

    expect(
      buildGradleCommand({
        args: [":app:assembleDebug"],
        command: "./gradlew",
        environment: { CI: "true" },
        osPlatform: "linux",
      }),
    ).toStrictEqual({ args: [":app:assembleDebug"], command: "./gradlew" });
  });
});

describe(parseCliOptions, () => {
  it("parses family, optional --headless, and optional AVD name", () => {
    expect(parseCliOptions(["phone"])).toStrictEqual({
      avdName: undefined,
      family: "phone",
      headless: false,
    });

    expect(parseCliOptions(["phone", "--", "--headless", "Medium_Phone"])).toStrictEqual({
      avdName: "Medium_Phone",
      family: "phone",
      headless: true,
    });

    expect(parseCliOptions(["tablet", "--", "Pixel_Tablet"])).toStrictEqual({
      avdName: "Pixel_Tablet",
      family: "tablet",
      headless: false,
    });
  });
});

describe(parseUiTestOptions, () => {
  it("extracts --avd and preserves extra Gradle arguments", () => {
    expect(
      parseUiTestOptions({
        arguments: [
          "--avd",
          "Pixel_Tablet",
          "--console=plain",
          "-Pandroid.testInstrumentationRunnerArguments.class=Foo",
        ],
        environment: {},
      }),
    ).toStrictEqual({
      avdName: "Pixel_Tablet",
      gradleArgs: ["--console=plain", "-Pandroid.testInstrumentationRunnerArguments.class=Foo"],
    });

    expect(
      parseUiTestOptions({
        arguments: ["--console=plain"],
        environment: { ZOONK_TEST_AVD: "Medium_Phone" },
      }),
    ).toStrictEqual({ avdName: "Medium_Phone", gradleArgs: ["--console=plain"] });

    expect(isDryRunGradleArgs(["--offline", "--dry-run"])).toBe(true);
    expect(isDryRunGradleArgs(["-m"])).toBe(true);
    expect(isDryRunGradleArgs(["--offline"])).toBe(false);

    expect(
      filterPrebuildGradleArgs([
        "--offline",
        "--max-workers=1",
        "--tests",
        "com.zoonk.android.SomeTest",
        "--fail-fast",
        "-Pandroid.testInstrumentationRunnerArguments.class=Foo",
        "-PcustomProp=1",
      ]),
    ).toStrictEqual(["--offline", "--max-workers=1", "-PcustomProp=1"]);
  });
});

describe(startConsolePortListener, () => {
  it("resolves the emulator serial reported over TCP", async () => {
    const listener = await startConsolePortListener();
    const serialPromise = listener.waitForSerial();

    const client = net.connect(listener.port, "127.0.0.1", () => {
      client.end("5558");
    });

    await expect(serialPromise).resolves.toBe("emulator-5558");

    client.destroy();
  });
});
