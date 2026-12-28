import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";

const root = resolve(import.meta.dirname, "../..");

const files = execFileSync(
  "git",
  ["ls-files", "--", "*package.json", "*vitest*.config.*", "*playwright*.config.*"],
  { cwd: root, encoding: "utf8" },
)
  .split("\n")
  .filter((file) => existsSync(join(root, file)));

const read = (file: string) => readFileSync(join(root, file), "utf8");

/** The module itself, or a config that imports it. */
const REFUSES = /live-zoonk|@zoonk\/e2e\/base\.config|vitest\.workflow\.config/u;

test("every suite refuses the live product's names", () => {
  const configs = files.filter((file) =>
    /(?:^|\/)(?:vitest|playwright)[\w.]*\.config\.\w+$/u.test(file),
  );

  expect(
    configs.filter((file) => !REFUSES.test(read(file))),
    'Import "packages/testing/src/refuse-live-zoonk.mjs" first in these configs, by relative path, so their tests can\'t reach the live product.',
  ).toStrictEqual([]);

  const withoutConfig = files.filter(
    (file) =>
      file.endsWith("package.json") &&
      /"test": "vitest\b/u.test(read(file)) &&
      !configs.some((config) => dirname(config) === dirname(file)),
  );

  expect(
    withoutConfig,
    "These run Vitest without a config, so nothing keeps their tests off the live product: add a vitest.config.mts like packages/i18n's.",
  ).toStrictEqual([]);
});
