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

beforeEach(() => run.mockReset());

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
