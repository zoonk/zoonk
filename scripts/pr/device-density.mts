import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { adb } from "./adb.mts";

const run = promisify(execFile);
const ANDROID_BASE_DPI = 160;

const SIMULATOR_PROFILES = z.object({
  devices: z.record(
    z.string(),
    z.array(z.object({ deviceTypeIdentifier: z.string(), udid: z.string() })),
  ),
  devicetypes: z.array(z.object({ bundlePath: z.string(), identifier: z.string() })),
});

export async function simulatorScale(udid: string): Promise<number> {
  const { stdout } = await run("xcrun", ["simctl", "list", "-j"]);
  const { devices, devicetypes } = SIMULATOR_PROFILES.parse(JSON.parse(stdout));

  const device = Object.values(devices)
    .flat()
    .find((candidate) => candidate.udid.toUpperCase() === udid.toUpperCase());

  const profile = devicetypes.find(({ identifier }) => identifier === device?.deviceTypeIdentifier);

  if (!profile) {
    throw new Error(
      `No CoreSimulator device type found for ${udid}. Check \`xcrun simctl list -j\`.`,
    );
  }

  const capabilities = join(profile.bundlePath, "Contents", "Resources", "capabilities.plist");

  const density = await run("plutil", [
    "-extract",
    "capabilities.ArtworkTraits.ArtworkDeviceScaleFactor",
    "raw",
    "-o",
    "-",
    capabilities,
  ]);

  return z.number().positive().parse(Number(density.stdout.trim()));
}

export async function emulatorScale(serial: string): Promise<number> {
  const { stdout } = await adb(["-s", serial, "shell", "wm", "density"]);
  const override = /^Override density: (?<dpi>\d+)$/mu.exec(stdout.trim())?.groups?.dpi;
  const physical = /^Physical density: (?<dpi>\d+)$/mu.exec(stdout.trim())?.groups?.dpi;
  const density = Number(override ?? physical);

  if (!Number.isSafeInteger(density) || density <= 0) {
    throw new Error(
      `Could not read the density of ${serial}. Check \`adb -s ${serial} shell wm density\`.`,
    );
  }

  return density / ANDROID_BASE_DPI;
}
