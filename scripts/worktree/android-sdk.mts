import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAndroidSdkDirectory } from "../../apps/android/scripts/emulators.mts";

/** A `.properties` value keeps a backslash or colon only when escaped, as Android Studio writes it. */
function escapeProperty(value: string): string {
  return value.replaceAll("\\", String.raw`\\`).replaceAll(":", String.raw`\:`);
}

/**
 * Raw `./gradlew` reads the SDK from `ANDROID_HOME` or the ignored `local.properties`, and a new
 * worktree has neither, so Gradle stops with "SDK location not found".
 */
export function writeAndroidSdkLocation({
  sdk = getAndroidSdkDirectory(),
  worktree,
}: {
  sdk?: string;
  worktree: string;
}): string | undefined {
  const file = join(worktree, "apps", "android", "local.properties");

  if (process.env.CI || existsSync(file) || !existsSync(sdk)) {
    return;
  }

  writeFileSync(file, `sdk.dir=${escapeProperty(sdk)}\n`);
  return file;
}
