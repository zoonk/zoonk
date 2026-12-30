import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getAndroidSdkDirectory } from "../../apps/android/scripts/emulators.mts";

/** Gradle runs `init.d` by name and the last limit set wins, so the developer's own scripts there beat this one. */
const FILE_NAME = "00-zoonk-caches.init.gradle";

/** Groovy, because every Gradle version on the machine runs it, and a Kotlin script wouldn't compile before 8.8. */
const INIT_SCRIPT = `// Written once by Zoonk's pnpm worktree:setup. Change the days here if you want others.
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

/** Gradle runs these before `init.d`, so this script would beat a limit set in them. */
function hasOwnLimits(gradleHome: string): boolean {
  return ["init.gradle", "init.gradle.kts"]
    .map((name) => join(gradleHome, name))
    .some((file) => existsSync(file) && /removeUnusedEntries/iu.test(readFileSync(file, "utf8")));
}

/** Gradle takes these limits only from an init script in its home, never from a project. */
export function limitGradleCaches({
  gradleHome = process.env.GRADLE_USER_HOME || join(homedir(), ".gradle"),
  sdk = getAndroidSdkDirectory(),
}: { gradleHome?: string; sdk?: string } = {}): string | undefined {
  const directory = join(gradleHome, "init.d");
  const file = join(directory, FILE_NAME);

  if (process.env.CI || existsSync(file) || !existsSync(sdk) || hasOwnLimits(gradleHome)) {
    return;
  }

  mkdirSync(directory, { recursive: true });
  writeFileSync(file, INIT_SCRIPT);
  return file;
}
