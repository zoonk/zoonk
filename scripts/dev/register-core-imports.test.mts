import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const HOOKS = join(import.meta.dirname, "register-core-imports.mts");

test("resolves a CommonJS require.resolve from TypeScript, as rendering a PDF page does", () => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "core-imports-")));
  const script = join(directory, "render.mts");
  writeFileSync(join(directory, "data.json"), "{}");

  writeFileSync(
    script,
    'import { createRequire } from "node:module";\nconsole.log(createRequire(import.meta.url).resolve("./data.json"));\n',
  );

  const { status, stderr, stdout } = spawnSync(process.execPath, ["--import", HOOKS, script], {
    encoding: "utf8",
  });

  expect({ status, stderr }).toStrictEqual({ status: 0, stderr: "" });
  expect(stdout.trim()).toBe(join(directory, "data.json"));
});
