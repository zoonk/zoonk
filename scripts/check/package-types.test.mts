import { globSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");
const manifestSchema = z.object({ scripts: z.record(z.string(), z.string()) });

test("every Next.js app checks the route types Next.js generates for it", () => {
  const apps = globSync("apps/*/next.config.ts", { cwd: ROOT }).map((path) => dirname(path));

  const unchecked = apps.filter((app) => {
    const manifest: unknown = JSON.parse(readFileSync(join(ROOT, app, "package.json"), "utf8"));
    return !manifestSchema.parse(manifest).scripts["check:types"];
  });

  expect(apps).not.toHaveLength(0);

  expect(
    unchecked,
    'Add "check:types": "node ../../scripts/check/package-types.mts" to each app\'s scripts: lint skips the generated types, so nothing else sees a page with no default export.',
  ).toStrictEqual([]);
});
