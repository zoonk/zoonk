import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUTO_SWEEP_COOLDOWN_MS,
  LOW_DISK_FREE_BYTES,
  changedSince,
  findBuildOutputs,
  moveBuildOutput,
  shouldSkipAutomaticSweep,
} from "./sweep-outputs.mts";

function makeTree(paths: string[]): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-sweep-")));

  for (const path of paths) {
    const target = join(root, path);

    if (path.endsWith("/")) {
      mkdirSync(target, { recursive: true });
    } else {
      mkdirSync(join(target, ".."), { recursive: true });
      writeFileSync(target, "");
    }
  }

  return root;
}

describe(findBuildOutputs, () => {
  it("finds a worktree's builds and keeps its dependencies, sources and notes", () => {
    const root = makeTree([
      "node_modules/next/dist/",
      "apps/main/.next/server/",
      "apps/main/.next-e2e/cache/",
      "apps/apple/DerivedData/Make/info.plist",
      "apps/apple/DerivedData/Make/Build/",
      "apps/apple/DerivedData/Make/Logs/Test/run.xcresult/",
      "apps/apple/ZoonkCore/Package.swift",
      "apps/apple/ZoonkCore/.build/debug/",
      "apps/android/settings.gradle.kts",
      "apps/android/build/",
      "apps/android/.gradle/",
      "apps/android/core/ui/build.gradle.kts",
      "apps/android/core/ui/build/",
      "apps/main/node_modules/.bin/",
      "apps/api/.next/workflow-data/world.db",
      "scripts/marketing/studio/.next/server/",
      "packages/ui/src/build/index.ts",
      "tmp/review/build/REPORT.md",
    ]);

    expect(findBuildOutputs({ inWorktree: true, root }).toSorted()).toStrictEqual(
      [
        "apps/android/.gradle",
        "apps/android/build",
        "apps/android/core/ui/build",
        "apps/apple/DerivedData/Make/Build",
        "apps/apple/ZoonkCore/.build",
        "apps/main/.next",
        "apps/main/.next-e2e",
        "scripts/marketing/studio/.next",
      ].map((path) => join(root, path)),
    );
  });

  it("finds builds and dependencies in a scratch folder and keeps Xcode's test results", () => {
    const root = makeTree([
      "session/scratchpad/before-dd/info.plist",
      "session/scratchpad/before-dd/Build/Products/",
      "session/scratchpad/before-dd/Logs/Test/run.xcresult/",
      "session/scratchpad/shots/home.png",
      "session/verify/node_modules/zod/",
      "task/build/lane/apple/DerivedData/info.plist",
      "task/build/lane/apple/DerivedData/SourcePackages/",
      "task/build/REPORT.md",
      "copy/apps/android/build.gradle.kts",
      "copy/apps/android/build/",
    ]);

    expect(findBuildOutputs({ inWorktree: false, root }).toSorted()).toStrictEqual(
      [
        "copy/apps/android/build",
        "session/scratchpad/before-dd/Build",
        "session/verify/node_modules",
        "task/build/lane/apple/DerivedData/SourcePackages",
      ].map((path) => join(root, path)),
    );
  });

  it("leaves the folders it's told to skip, such as worktrees inside a scratch folder", () => {
    const root = makeTree(["worktree/node_modules/zod/", "other/node_modules/zod/"]);

    expect(
      findBuildOutputs({ inWorktree: false, root, skip: new Set([join(root, "worktree")]) }),
    ).toStrictEqual([join(root, "other/node_modules")]);
  });

  it("finds what Xcode remakes when the scratch folder is itself Xcode's build folder", () => {
    const root = makeTree(["info.plist", "Build/Products/", "Logs/Test/run.xcresult/"]);

    expect(findBuildOutputs({ inWorktree: false, root })).toStrictEqual([join(root, "Build")]);
  });

  it("still finds what's left after an earlier sweep removed the Xcode build's products", () => {
    const root = makeTree(["dd/info.plist", "dd/ModuleCache.noindex/", "dd/Logs/Build/"]);

    expect(findBuildOutputs({ inWorktree: false, root })).toStrictEqual([
      join(root, "dd/ModuleCache.noindex"),
    ]);
  });

  it("finds nothing when the scratch folder is itself a worktree to skip", () => {
    const root = makeTree(["apps/main/node_modules/zod/"]);

    expect(findBuildOutputs({ inWorktree: false, root, skip: new Set([root]) })).toStrictEqual([]);
  });
});

describe(moveBuildOutput, () => {
  it("leaves local workflow runs and test results where they were", () => {
    const root = makeTree([
      ".next/server/page.js",
      ".next/workflow-data/world.db",
      "build/intermediates/classes.dex",
      "build/reports/lint.html",
      "build/test-results/run.xml",
      "trash/",
    ]);

    moveBuildOutput({ output: join(root, ".next"), to: join(root, "trash/next") });
    moveBuildOutput({ output: join(root, "build"), to: join(root, "trash/build") });

    expect(readdirSync(join(root, ".next"))).toStrictEqual(["workflow-data"]);
    expect(existsSync(join(root, ".next/workflow-data/world.db"))).toBe(true);
    expect(readdirSync(join(root, "build")).toSorted()).toStrictEqual(["reports", "test-results"]);
  });
});

describe(changedSince, () => {
  it("sees a build log written a few folders down", () => {
    const root = makeTree(["DerivedData/Make/Logs/Build/run.xcactivitylog"]);
    const old = new Date("2026-01-01T00:00:00Z");

    for (const path of ["DerivedData", "DerivedData/Make", "DerivedData/Make/Logs"]) {
      utimesSync(join(root, path), old, old);
    }

    const target = join(root, "DerivedData");

    expect(changedSince({ since: old.getTime(), target })).toBe(true);
    expect(changedSince({ since: Date.now() + 1000, target })).toBe(false);
  });
});

describe(shouldSkipAutomaticSweep, () => {
  const now = 1_800_000_000_000;
  const plentyOfDisk = LOW_DISK_FREE_BYTES * 2;

  it("skips automatic sweeps within the hourly cooldown unless disk is low or forced manually", () => {
    expect(
      shouldSkipAutomaticSweep({
        automatic: true,
        dryRun: false,
        freeDiskBytes: plentyOfDisk,
        lastSweepAtMs: now - AUTO_SWEEP_COOLDOWN_MS + 1000,
        now,
      }),
    ).toBe(true);

    expect(
      shouldSkipAutomaticSweep({
        automatic: true,
        dryRun: false,
        freeDiskBytes: plentyOfDisk,
        lastSweepAtMs: now - AUTO_SWEEP_COOLDOWN_MS,
        now,
      }),
    ).toBe(false);

    expect(
      shouldSkipAutomaticSweep({
        automatic: true,
        dryRun: false,
        freeDiskBytes: LOW_DISK_FREE_BYTES - 1,
        lastSweepAtMs: now - 1000,
        now,
      }),
    ).toBe(false);

    expect(
      shouldSkipAutomaticSweep({
        automatic: false,
        dryRun: false,
        freeDiskBytes: plentyOfDisk,
        lastSweepAtMs: now - 1000,
        now,
      }),
    ).toBe(false);

    expect(
      shouldSkipAutomaticSweep({
        automatic: true,
        dryRun: true,
        freeDiskBytes: plentyOfDisk,
        lastSweepAtMs: now - 1000,
        now,
      }),
    ).toBe(false);
  });
});
