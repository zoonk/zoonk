import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

function checkAppleFormatting(files: string[]) {
  const fixture = mkdtempSync(path.join(tmpdir(), "zoonk-swift-filenames-"));

  try {
    const scripts = path.join(fixture, "scripts");
    mkdirSync(scripts);

    for (const name of [
      "app-sources.mts",
      "check-formatting.mts",
      "formatting-rules.mts",
      "check-swift-filenames.mts",
    ]) {
      copyFileSync(path.join(import.meta.dirname, name), path.join(scripts, name));
    }

    for (const file of files) {
      const target = path.join(fixture, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, "struct Example {}\n");
    }

    return spawnSync(
      "make",
      ["-f", path.join(import.meta.dirname, "../Makefile"), "formatting-check"],
      { cwd: fixture, encoding: "utf8" },
    );
  } finally {
    rmSync(fixture, { force: true, recursive: true });
  }
}

describe("the Apple Swift filename check", () => {
  it("fails the Apple check and names every file sharing a Swift basename", () => {
    const result = checkAppleFormatting([
      "Zoonk/First/Example.swift",
      "Zoonk/Second/Example.swift",
      "ZoonkTests/Example.swift",
    ]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Rename");
    expect(result.stderr).toContain("Zoonk/First/Example.swift");
    expect(result.stderr).toContain("Zoonk/Second/Example.swift");
    expect(result.stderr).toContain("ZoonkTests/Example.swift");
  });

  it("fails when it finds no Swift sources to check", () => {
    const result = checkAppleFormatting(["README.md"]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("No Swift files");
  });

  it("passes when sources have unique basenames and allows multiple Package.swift manifests", () => {
    const result = checkAppleFormatting([
      "Zoonk/First/Example.swift",
      "Zoonk/Second/Other.swift",
      "ZoonkAPI/Package.swift",
      "ZoonkAPIGenerator/Package.swift",
      "ZoonkCore/Package.swift",
    ]);

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("fails when ZoonkCore shares a non-manifest basename with Zoonk", () => {
    const result = checkAppleFormatting([
      "Zoonk/Feature/Example.swift",
      "ZoonkCore/Sources/ZoonkCore/Example.swift",
    ]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Zoonk/Feature/Example.swift");
    expect(result.stderr).toContain("ZoonkCore/Sources/ZoonkCore/Example.swift");
  });
});
