import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { generatedFiles } from "./acts.mts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

describe("the native apps' character acts", () => {
  it.each(generatedFiles())("$path plays main's acts (run pnpm characters)", ({ path, source }) => {
    expect(readFileSync(join(repoRoot, path), "utf8")).toBe(source);
  });
});
