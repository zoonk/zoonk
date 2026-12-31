// Codex and Claude Code run this file with `node` before a new worktree has dependencies, so nothing
// it imports may come from node_modules.
import { realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { syncCachedApiClients } from "../../apps/apple/scripts/api-client.mts";
import { startLoadRecorder } from "../dev/load-record.mts";
import { getPnpmCommand } from "../dev/process.mts";
import { configureAndroidDebugSigning } from "./android-debug-signing.mts";
import { writeAndroidSdkLocation } from "./android-sdk.mts";
import { startCleanup } from "./cleanup.mts";
import {
  checkoutDatabaseUrls,
  copyEnvironment,
  localSource,
  writeEnvironment,
} from "./environment.mts";
import { limitGradleBuildCache } from "./gradle-build-cache.mts";
import { findPostgresProblem, run, together, withDatabaseLock, worktreeLock } from "./postgres.mts";
import { setUpDatabases } from "./set-up-databases.mts";
import { startSweep } from "./sweep.mts";

const worktree = realpathSync(resolve(import.meta.dirname, "../.."));

/** `pnpm db:setup` runs after the reader's own `pnpm install`; a new worktree has no dependencies yet. */
const install = !process.argv.includes("--skip-install");

function log(message: string): void {
  process.stdout.write(`${message}\n`);
}

function installDependencies(): Promise<string> {
  if (!install) {
    return Promise.resolve("");
  }

  const pnpm = getPnpmCommand(process.env);

  // Direct setup calls have no npm_execpath, and pnpm may only be a .cmd shim on Windows.
  if (process.platform === "win32" && pnpm.command === "pnpm") {
    return run({
      args: ["/d", "/s", "/c", "pnpm install --frozen-lockfile --prefer-offline"],
      command: process.env.ComSpec || "cmd.exe",
      cwd: worktree,
    });
  }

  return run({
    args: [...pnpm.args, "install", "--frozen-lockfile", "--prefer-offline"],
    command: pnpm.command,
    cwd: worktree,
  });
}

async function setUpGitLfs(): Promise<void> {
  const installed = await run({ args: ["lfs", "version"], command: "git", cwd: worktree }).then(
    () => true,
    () => false,
  );

  if (!installed) {
    log(
      "Git LFS isn't installed, so the public site's pictures don't show and evals can't run. Install it (brew install git-lfs), then run pnpm worktree:setup.",
    );

    return;
  }

  try {
    await run({ args: ["lfs", "install", "--local"], command: "git", cwd: worktree });
    await run({ args: ["lfs", "pull"], command: "git", cwd: worktree });
  } catch (error) {
    log(
      `Git LFS couldn't set up this checkout, so the public site's pictures may not show and pushes may leave files behind: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function setGitConfig(key: string, value: string): Promise<string> {
  const args = ["config", "--local", "--replace-all", key, value];
  return run({ args, command: "git", cwd: worktree });
}

/**
 * A hook in Git's config runs beside Git LFS's own pre-push file (Git before 2.54 ignores it). Every
 * worktree shares that config, so one on a commit without the script skips it.
 */
async function setUpPushHook(): Promise<void> {
  const script = "scripts/worktree/one-branch-per-push.sh";

  try {
    await setGitConfig("hook.one-branch-per-push.command", `[ ! -f ${script} ] || sh ${script}`);
    await setGitConfig("hook.one-branch-per-push.event", "pre-push");
  } catch (error) {
    log(
      `Git couldn't set up the check for pushes of several branches: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function setUpGit(): Promise<void> {
  // Both write the shared config, which Git locks, so they take turns.
  await setUpPushHook();
  await setUpGitLfs();
}

async function setUpDependenciesAndDatabases({
  primary,
  source,
}: {
  primary: string;
  source: URL | null;
}): Promise<void> {
  if (!source) {
    log(
      `Skipping the databases: ${process.env.CI ? "CI configures its own" : `${join(primary, "packages/db/.env")} points at a server on another machine`}.`,
    );

    await installDependencies();
    return;
  }

  const isolated = primary !== worktree;

  await withDatabaseLock({
    action: async () => {
      const started = performance.now();

      if (isolated) {
        writeEnvironment({ source, worktree });
      }

      log(
        install
          ? "Installing dependencies and preparing the databases…"
          : "Preparing the databases…",
      );

      const installed = installDependencies();

      const [names] = await together([
        setUpDatabases({
          installed,
          isolated,
          source,
          urls: checkoutDatabaseUrls(worktree),
          worktree,
        }),
        installed,
      ]);

      const seconds = ((performance.now() - started) / 1000).toFixed(2);
      log(`Dependencies and databases ready in ${seconds}s: ${names.join(", ")}`);
    },
    name: worktreeLock(worktree),
    source,
  });

  startCleanup();
}

async function main(): Promise<void> {
  const started = performance.now();

  const commonDirectory = await run({
    args: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    command: "git",
    cwd: worktree,
  });

  const primary = realpathSync(dirname(commonDirectory));
  copyEnvironment({ primary, worktree });
  configureAndroidDebugSigning(worktree);
  const sdkLocation = writeAndroidSdkLocation({ worktree });

  if (sdkLocation) {
    log(`Wrote the Android SDK location to ${sdkLocation}.`);
  }

  const buildCacheLimit = limitGradleBuildCache();

  if (buildCacheLimit) {
    log(`Limited Gradle's build cache to two days in ${buildCacheLimit}.`);
  }

  if (
    process.platform === "darwin" &&
    syncCachedApiClients({ appleRoot: join(worktree, "apps", "apple") })
  ) {
    log("Synced the cached Apple API client.");
  }

  const source = process.env.CI ? null : localSource(primary);
  const problem = source && (await findPostgresProblem(source));

  if (problem) {
    process.stderr.write(`${problem}\n`);
    process.exitCode = 1;
    return;
  }

  await together([setUpGit(), setUpDependenciesAndDatabases({ primary, source })]);

  if (!process.env.CI) {
    // Each new worktree makes room for itself by clearing what idle ones left behind.
    startSweep();
    startLoadRecorder();
  }

  log(`Ready in ${((performance.now() - started) / 1000).toFixed(2)}s.`);
}

await main();
