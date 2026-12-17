import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { clearBuildOutput } from "./build-output.mts";

test("clears the previous build while preserving caches and local runtime state", () => {
  const output = mkdtempSync(join(tmpdir(), "dev-build-output-"));
  const preserved = ["cache", "dev", "workflow-data"];

  try {
    for (const name of [...preserved, "server", "static"]) {
      mkdirSync(join(output, name));
      writeFileSync(join(output, name, "file"), "");
    }

    writeFileSync(join(output, "BUILD_ID"), "previous");
    clearBuildOutput(output);

    expect(new Set(readdirSync(output, { encoding: "utf8", recursive: true }))).toStrictEqual(
      new Set(preserved.flatMap((name) => [name, join(name, "file")])),
    );
  } finally {
    rmSync(output, { force: true, recursive: true });
  }
});
