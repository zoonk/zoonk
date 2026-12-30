import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getAndroidSdkDirectory } from "../../apps/android/scripts/emulators.mts";

const FILE_NAME = "zoonk-caches.init.gradle";

/** Groovy, because every Gradle version on the machine runs it, and a Kotlin script wouldn't compile before 8.8. */
const INIT_SCRIPT = `// Written by Zoonk's pnpm worktree:setup, which replaces it. To choose your own limits, set
// \`caches\` in another init script here, and the setup removes this one.
//
// Every task has its own checkout, so what a build saves is soon out of date: almost nothing is used
// again after two days, and Gradle's seven fill the disk.
if (GradleVersion.current() >= GradleVersion.version("8.8")) {
    beforeSettings { settings ->
        settings.caches {
            buildCache.removeUnusedEntriesAfterDays = 2
            createdResources.removeUnusedEntriesAfterDays = 2
        }
    }
}
`;

function setsCaches(file: string): boolean {
  return existsSync(file) && /\bcaches\b/u.test(readFileSync(file, "utf8"));
}

/**
 * Gradle takes these limits only from an init script in its home, never from a project. A script of
 * the developer's own that sets them wins.
 */
export function limitGradleCaches({
  gradleHome = process.env.GRADLE_USER_HOME || join(homedir(), ".gradle"),
  sdk = getAndroidSdkDirectory(),
}: { gradleHome?: string; sdk?: string } = {}): string | undefined {
  if (process.env.CI || !existsSync(sdk)) {
    return;
  }

  const directory = join(gradleHome, "init.d");
  const file = join(directory, FILE_NAME);
  mkdirSync(directory, { recursive: true });

  const own = [
    join(gradleHome, "init.gradle"),
    join(gradleHome, "init.gradle.kts"),
    ...readdirSync(directory)
      .filter((name) => name !== FILE_NAME && /\.gradle(?:\.kts)?$/u.test(name))
      .map((name) => join(directory, name)),
  ];

  if (own.some((script) => setsCaches(script))) {
    rmSync(file, { force: true });
    return;
  }

  if (existsSync(file) && readFileSync(file, "utf8") === INIT_SCRIPT) {
    return;
  }

  writeFileSync(file, INIT_SCRIPT);
  return file;
}
