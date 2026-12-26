import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PREVIOUS_BUILD = new Date("2026-01-01T00:00:00Z");
const SOURCE_EDIT = new Date("2026-01-02T00:00:00Z");
const CURRENT_BUILD = new Date("2026-01-03T00:00:00Z");
const ORIGINAL = "let count = 2\n";

function checkCatalogs({
  hasExtraction = true,
  builtSource = ORIGINAL,
  extractionSource,
  finishBuild = true,
  hasOtherArchitecture = false,
  objectTime = PREVIOUS_BUILD,
  source = builtSource,
}: {
  builtSource?: string;
  extractionSource?: string;
  finishBuild?: boolean;
  hasExtraction?: boolean;
  hasOtherArchitecture?: boolean;
  objectTime?: Date;
  source?: string;
} = {}) {
  const fixture = mkdtempSync(path.join(tmpdir(), "zoonk-catalog-check-"));

  try {
    const scripts = path.join(fixture, "scripts");
    const sourceFile = path.join(fixture, "Zoonk", "Note.swift");

    const objects = path.join(
      fixture,
      "DerivedData/Make/Build/Intermediates.noindex/Zoonk.build/Debug-maccatalyst/Zoonk.build/Objects-normal/arm64",
    );

    const file = path.join(objects, "Note.stringsdata");
    const object = path.join(objects, "Note.o");
    const check = path.join(scripts, "check-strings.mts");
    const stamp = "stamp-string-extraction.sh";

    mkdirSync(scripts);
    mkdirSync(path.dirname(sourceFile));
    mkdirSync(path.join(fixture, "ZoonkShared"));
    mkdirSync(objects, { recursive: true });
    copyFileSync(path.join(import.meta.dirname, "check-strings.mts"), check);
    copyFileSync(path.join(import.meta.dirname, stamp), path.join(scripts, stamp));

    const buildEnvironment = {
      ...process.env,
      ARCHS: "arm64",
      CONFIGURATION: "Debug",
      SRCROOT: fixture,
      TARGET_TEMP_DIR: path.resolve(objects, "../.."),
    };

    const runPhase = (args: string[]) => {
      const result = spawnSync("sh", [path.join(scripts, stamp), ...args], {
        encoding: "utf8",
        env: buildEnvironment,
      });

      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
    };

    writeFileSync(sourceFile, builtSource);
    runPhase([]);
    writeFileSync(object, "");
    utimesSync(object, objectTime, objectTime);

    if (hasExtraction) {
      writeFileSync(
        file,
        JSON.stringify({ source: extractionSource ?? sourceFile, tables: {}, version: 1 }),
      );

      utimesSync(file, PREVIOUS_BUILD, PREVIOUS_BUILD);
    }

    if (hasOtherArchitecture) {
      const olderObjects = path.resolve(objects, "../x86_64");
      mkdirSync(olderObjects);

      writeFileSync(
        path.join(olderObjects, "Note.stringsdata"),
        JSON.stringify({ source: sourceFile, tables: {}, version: 1 }),
      );
    }

    if (finishBuild) {
      runPhase(["finish"]);
    }

    writeFileSync(sourceFile, source);
    utimesSync(sourceFile, SOURCE_EDIT, SOURCE_EDIT);

    return spawnSync(process.execPath, [check], { encoding: "utf8" });
  } finally {
    rmSync(fixture, { force: true, recursive: true });
  }
}

describe("compiled String Catalog freshness", () => {
  it("accepts unchanged extraction when its Swift file was rebuilt", () => {
    const result = checkCatalogs({ builtSource: `${ORIGINAL}// Comment changed\n` });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("requires a build of the latest source edit even if its timestamp is old", () => {
    const result = checkCatalogs({ objectTime: CURRENT_BUILD, source: "let count = 3\n" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Missing current string extraction for 1 Swift files");
  });

  it("requires extraction alongside the compiled object", () => {
    const result = checkCatalogs({ hasExtraction: false, objectTime: CURRENT_BUILD });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Missing current string extraction for 1 Swift files");
  });

  it("rejects extraction left by an architecture the build did not compile", () => {
    const result = checkCatalogs({ hasExtraction: false, hasOtherArchitecture: true });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Missing current string extraction for 1 Swift files");
  });

  it("rejects output from a build that did not finish compiling", () => {
    const result = checkCatalogs({ finishBuild: false, objectTime: CURRENT_BUILD });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Missing current string extraction for 1 Swift files");
  });

  it("normalizes prefix-mapped and cross-worktree CAS extraction paths back to this checkout", () => {
    const mapped = checkCatalogs({ extractionSource: "/^src/Zoonk/Note.swift" });

    expect(mapped.stderr).toBe("");
    expect(mapped.status).toBe(0);

    const appleMapped = checkCatalogs({ extractionSource: "/^apple/Zoonk/Note.swift" });

    expect(appleMapped.stderr).toBe("");
    expect(appleMapped.status).toBe(0);

    const otherWorktree = checkCatalogs({
      extractionSource: "/other/worktree/apps/apple/Zoonk/Note.swift",
    });

    expect(otherWorktree.stderr).toBe("");
    expect(otherWorktree.status).toBe(0);

    const staleMapped = checkCatalogs({
      extractionSource: "/^src/Zoonk/Note.swift",
      source: "let count = 3\n",
    });

    expect(staleMapped.status).toBe(1);
    expect(staleMapped.stderr).toContain("Missing current string extraction for 1 Swift files");
  });
});
