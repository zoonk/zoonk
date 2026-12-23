import { globSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");

/** Compares an app's untranslated examples with its catalogs, and ships in no app. */
const READS_AN_APP = new Set(["packages/i18n/src/translations/static-copy.ts"]);

const manifestSchema = z.object({
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
  name: z.string(),
});

const readManifest = (path: string) =>
  manifestSchema.parse(JSON.parse(readFileSync(join(ROOT, path), "utf8")));

const APPS = new Set(
  globSync("apps/*/package.json", { cwd: ROOT }).map((path) => readManifest(path).name),
);

const SOURCES = globSync("packages/*/src/**/*.{ts,tsx,mts}", {
  cwd: ROOT,
  exclude: (path) => /generated|node_modules|\.test\./u.test(path),
});

function readSpecifiers(source: string, text: string): string[] {
  const { staticExports, staticImports } = parseSync(source, text).module;

  return [
    ...staticImports.map((entry) => entry.moduleRequest.value),
    ...staticExports.flatMap(({ entries }) =>
      entries.flatMap((entry) => entry.moduleRequest?.value ?? []),
    ),
    ...[...text.matchAll(/\bimport\(\s*["'`](?<name>[^"'`$]+)/gu)].flatMap(
      ({ groups }) => groups?.name ?? [],
    ),
  ];
}

function leadsToApp(file: string, specifier: string): boolean {
  if (specifier.startsWith(".")) {
    return relative(ROOT, resolve(ROOT, file, "..", specifier)).startsWith("apps/");
  }

  const [name = ""] = specifier.split("/");
  return specifier.startsWith("@/") || APPS.has(name) || APPS.has(specifier);
}

describe("packages", () => {
  it("never depend on an app", () => {
    const found = globSync("packages/*/package.json", { cwd: ROOT }).flatMap((path) => {
      const { dependencies, devDependencies, name } = readManifest(path);

      return Object.keys({ ...dependencies, ...devDependencies })
        .filter((dependency) => APPS.has(dependency))
        .map((dependency) => `${name} depends on ${dependency}`);
    });

    expect(found).toStrictEqual([]);
  });

  it("never import an app, so another app can use them as they are", () => {
    const found = SOURCES.filter((path) => !READS_AN_APP.has(path)).flatMap((path) =>
      readSpecifiers(path, readFileSync(join(ROOT, path), "utf8"))
        .filter((specifier) => leadsToApp(path, specifier))
        .map((specifier) => `${path} imports ${specifier}`),
    );

    expect(found).toStrictEqual([]);
  });

  it("notices an app however it's named", () => {
    const text = [
      'import { a } from "../../../apps/sites/src/lib/site";',
      'export { b } from "@/lib/site";',
      'const c = import("sites/lib/site");',
      'import { d } from "@zoonk/core/brands/sites/request";',
    ].join("\n");

    const file = "packages/dashboard/src/example.ts";

    expect(
      readSpecifiers(file, text).filter((specifier) => leadsToApp(file, specifier)),
    ).toStrictEqual(["../../../apps/sites/src/lib/site", "@/lib/site", "sites/lib/site"]);
  });
});
