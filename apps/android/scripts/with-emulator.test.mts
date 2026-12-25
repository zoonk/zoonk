import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { androidDeviceClaims } from "./android-device-claims.mts";
import { tuneAvdConfigContent, tuneInstalledAvdConfigs } from "./avd-config.mts";
import { claimEmulatorBootSlot } from "./emulator-locks.mts";
import { selectInteractiveEmulator } from "./emulator-selection.mts";

describe(selectInteractiveEmulator, () => {
  it("excludes test, headless, claimed, and locked emulators", () => {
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
  });
});

describe(tuneInstalledAvdConfigs, () => {
  it("enables host GPU and caps cores at 2 in Apple Silicon AVD config.ini files idempotently", () => {
    const first = tuneAvdConfigContent({
      content: "hw.cpu.ncore=4\nhw.gpu.enabled=no\nhw.gpu.mode=auto\nhw.ramSize=2G\n",
    });

    expect(first.changed).toBe(true);

    expect(first.content).toBe(
      "hw.cpu.ncore=2\nhw.gpu.enabled=yes\nhw.gpu.mode=host\nhw.ramSize=2G\n",
    );

    const second = tuneAvdConfigContent({ content: first.content });

    expect(second.changed).toBe(false);

    const avdHome = mkdtempSync(path.join(tmpdir(), "zoonk-avd-home-"));

    try {
      const configPath = path.join(avdHome, "Pixel_Tablet.avd", "config.ini");
      mkdirSync(path.dirname(configPath), { recursive: true });
      writeFileSync(configPath, "hw.cpu.ncore=4\nhw.gpu.enabled=no\nhw.gpu.mode=auto\n", "utf8");

      const tuned = tuneInstalledAvdConfigs({
        avdHome,
        environment: {},
        osArch: "arm64",
        osPlatform: "darwin",
        report: () => false,
      });

      expect(tuned).toStrictEqual(["Pixel_Tablet"]);
      expect(readFileSync(configPath, "utf8")).toContain("hw.gpu.mode=host");

      expect(
        tuneInstalledAvdConfigs({
          avdHome,
          environment: {},
          osArch: "arm64",
          osPlatform: "darwin",
          report: () => false,
        }),
      ).toStrictEqual([]);
    } finally {
      rmSync(avdHome, { force: true, recursive: true });
    }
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
  it.runIf(process.platform === "darwin")(
    "reserves the final emulator slot atomically so two boots cannot overshoot the limit",
    async () => {
      const lockDirectory = mkdtempSync(path.join(tmpdir(), "zoonk-emu-slots-"));
      const slot = { adbPath: "adb", countRunning: () => 1, environment: {}, lockDirectory };

      try {
        const first = await claimEmulatorBootSlot({ ...slot, maxWaitMs: 200, pollIntervalMs: 20 });

        await expect(
          claimEmulatorBootSlot({ ...slot, maxWaitMs: 80, pollIntervalMs: 20 }),
        ).rejects.toThrow(/Timed out waiting for a free Android emulator slot/u);

        first.release();

        const second = await claimEmulatorBootSlot({ ...slot, maxWaitMs: 200, pollIntervalMs: 20 });

        second.release();
      } finally {
        rmSync(lockDirectory, { force: true, recursive: true });
      }
    },
  );
});
