import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vitest";
import { deviceBridge } from "./device.mts";
import type * as ChildProcess from "node:child_process";

const { run } = vi.hoisted(() => ({ run: vi.fn() }));

// Device command output is the platform boundary. The fixture runs on hosts without adb or Xcode.
vi.mock("node:child_process", async (importOriginal) => {
  const childProcess = await importOriginal<typeof ChildProcess>();
  const { promisify } = await import("node:util");

  return { ...childProcess, execFile: Object.assign(vi.fn(), { [promisify.custom]: run }) };
});

beforeEach(() => {
  run.mockReset();
  vi.stubEnv("ANDROID_HOME", join(tmpdir(), "no-android-sdk"));
});

test.each([
  ["Physical density: 420\n", 2.625],
  ["Physical density: 420\r\nOverride density: 320\r\n", 2],
])("records the effective Android density for %s", async (stdout, scale) => {
  run.mockResolvedValueOnce({ stdout });

  const bridge = deviceBridge({ command: "bound-device", platform: "android" });

  await expect(bridge.scale("emulator-5554")).resolves.toBe(scale);

  await bridge.screenshot({ file: "/tmp/picture.png", id: "emulator-5554", scale });

  expect(run.mock.calls).toStrictEqual([
    ["adb", ["-s", "emulator-5554", "shell", "wm", "density"]],
    [
      "bound-device",
      ["screenshot", "/tmp/picture.png", "--platform", "android", "--serial", "emulator-5554"],
    ],
  ]);
});

test("runs the SDK's adb when PATH has none", async () => {
  const sdk = mkdtempSync(join(tmpdir(), "android-sdk-"));
  mkdirSync(join(sdk, "platform-tools"));
  writeFileSync(join(sdk, "platform-tools", "adb"), "");
  vi.stubEnv("ANDROID_HOME", sdk);
  run.mockResolvedValueOnce({ stdout: "device\n" }).mockResolvedValue({ stdout: "Pixel\n" });

  await expect(deviceBridge({ platform: "android" }).describe("emulator-5554")).resolves.toBe(
    "Pixel, Android Pixel",
  );

  expect(run.mock.calls[0]).toStrictEqual([
    join(sdk, "platform-tools", "adb"),
    ["-s", "emulator-5554", "get-state"],
  ]);
});

test("says adb wasn't found, not that a booted emulator isn't there", async () => {
  run.mockRejectedValue(Object.assign(new Error("spawn adb ENOENT"), { code: "ENOENT" }));

  await expect(deviceBridge({ platform: "android" }).describe("emulator-5554")).rejects.toThrow(
    /adb wasn't found at .*no-android-sdk.* or on PATH.*ANDROID_HOME/u,
  );
});

test("reports an adb that can't run instead of reading it as a missing emulator", async () => {
  run.mockRejectedValue(Object.assign(new Error("spawn adb EACCES"), { code: "EACCES" }));

  await expect(deviceBridge({ platform: "android" }).describe("emulator-5554")).rejects.toThrow(
    "spawn adb EACCES",
  );
});

test("reads an emulator adb doesn't list as not booted", async () => {
  run.mockRejectedValue(
    Object.assign(new Error("Command failed"), {
      code: 1,
      stderr: "error: device 'emulator-5554' not found\n",
    }),
  );

  await expect(deviceBridge({ platform: "android" }).describe("emulator-5554")).resolves.toBeNull();
});
