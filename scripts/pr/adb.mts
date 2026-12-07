import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { getAdbPath } from "../../apps/android/scripts/emulators.mts";

const run = promisify(execFile);

/** An adb that couldn't be started, so no device's state is known. */
export class AdbNotFoundError extends Error {
  override name = "AdbNotFoundError";
}

/**
 * Runs adb from the Android SDK, where a default macOS shell doesn't look, and otherwise from
 * `PATH`. A missing adb fails with where it looked instead of reading as a missing device.
 */
export async function adb(args: string[]): Promise<{ stdout: string }> {
  const sdkAdb = getAdbPath();
  const file = existsSync(sdkAdb) ? sdkAdb : "adb";

  try {
    return await run(file, args);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new AdbNotFoundError(
        `adb wasn't found at ${sdkAdb} or on PATH. Install the Android SDK's platform-tools, or set ANDROID_HOME or ANDROID_SDK_ROOT to the SDK's folder.`,
        { cause: error },
      );
    }

    throw error;
  }
}
