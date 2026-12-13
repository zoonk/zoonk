import { describe, expect, it } from "vitest";
import { getSimulatorIdleMs } from "./trim-simulators.mts";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const udid = "59986CB7-31AA-46CB-9454-3ADCE950C9C1";
const other = "844CDB49-C41E-4696-88A5-CA59468ED7BC";
const devices = "/Users/someone/Library/Developer/CoreSimulator/Devices";

function boot(device: string, elapsedMs: number) {
  return {
    command: `launchd_sim ${devices}/${device}/data/var/run/launchd_bootstrap.plist`,
    elapsedMs,
  };
}

function app(device: string, elapsedMs: number) {
  return {
    command: `${devices}/${device}/data/Containers/Bundle/Application/D4E3EA5C/Zoonk.app/Zoonk`,
    elapsedMs,
  };
}

function daemon(device: string, elapsedMs: number) {
  return {
    command: `/Library/Developer/CoreSimulator/Profiles/Runtimes/iOS.simruntime/usr/libexec/mobileassetd ${devices}/${device}/data/`,
    elapsedMs,
  };
}

describe(getSimulatorIdleMs, () => {
  it("counts from the newest app launch on that simulator", () => {
    const processes = [
      boot(udid, 13 * 24 * HOUR_MS),
      app(udid, 18 * HOUR_MS),
      app(udid, 30 * MINUTE_MS),
      app(other, MINUTE_MS),
    ];

    expect(getSimulatorIdleMs({ processes, udid })).toBe(30 * MINUTE_MS);
  });

  it("counts from the boot when no app launched since, whatever iOS's own daemons do", () => {
    const processes = [boot(udid, 3 * HOUR_MS), daemon(udid, MINUTE_MS), app(other, MINUTE_MS)];

    expect(getSimulatorIdleMs({ processes, udid })).toBe(3 * HOUR_MS);
  });

  it("counts the simulator DeviceHub shows as in use", () => {
    const deviceHub = {
      command: `/Applications/Xcode.app/Contents/Applications/DeviceHub.app/Contents/MacOS/DeviceHub -CurrentDeviceUDID ${udid}`,
      elapsedMs: 12 * 24 * HOUR_MS,
    };

    expect(getSimulatorIdleMs({ processes: [boot(udid, 5 * HOUR_MS), deviceHub], udid })).toBe(0);

    expect(
      getSimulatorIdleMs({ processes: [boot(other, 5 * HOUR_MS), deviceHub], udid: other }),
    ).toBe(5 * HOUR_MS);
  });

  it("knows nothing about a simulator whose system isn't running", () => {
    expect(getSimulatorIdleMs({ processes: [boot(other, HOUR_MS)], udid })).toBeUndefined();
  });
});
