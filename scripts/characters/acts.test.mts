import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KOTLIN_FILE, SWIFT_FILE, kotlinSource, swiftSource } from "./acts.mts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

describe("the native apps' Trickster acts", () => {
  it.each([
    { file: SWIFT_FILE, source: swiftSource },
    { file: KOTLIN_FILE, source: kotlinSource },
  ])("$file plays main's acts (run pnpm characters)", ({ file, source }) => {
    expect(readFileSync(join(repoRoot, file), "utf8")).toBe(source());
  });
});
