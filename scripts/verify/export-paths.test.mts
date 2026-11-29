import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");

const KEPT_KEYS: Record<string, Record<string, string>> = {
  "@zoonk/auth": { ".": "the package's main entry, src/auth.ts" },
  "@zoonk/db": { "./enums": "Prisma's generated output, which git ignores" },
  "@zoonk/mailer": { ".": "the package's main entry, src/client.ts" },
};

const manifestSchema = z.object({ exports: z.record(z.string(), z.string()), name: z.string() });

type Manifest = z.infer<typeof manifestSchema>;

const PACKAGES = readdirSync(join(ROOT, "packages")).filter((folder) => {
  const manifest = statSync(join(ROOT, "packages", folder, "package.json"), {
    throwIfNoEntry: false,
  });

  return manifest?.isFile() === true && "exports" in readManifestJson(folder);
});

function readManifestJson(folder: string): object {
  return z
    .looseObject({})
    .parse(JSON.parse(readFileSync(join(ROOT, "packages", folder, "package.json"), "utf8")));
}

function pathKey(target: string): string {
  const key = target.replace(/^\.\/src\//u, "./").replace(/\.tsx?$/u, "");
  return key === "./index" ? "." : key.replace(/\/index$/u, "");
}

function exportPathProblems({ exports, name }: Manifest, hasFile: (target: string) => boolean) {
  const kept = KEPT_KEYS[name] ?? {};
  const keys = Object.keys(exports);
  const unsorted = keys.find((key, index) => index > 0 && key < String(keys[index - 1]));

  const order = unsorted
    ? [`${name}: "${unsorted}" is out of order. Keep the exports sorted by key.`]
    : [];

  const entries = Object.entries(exports).flatMap(([key, target]) => {
    if (!Object.hasOwn(kept, key) && key !== pathKey(target)) {
      return [
        `${name}: "${key}" must be "${pathKey(target)}", the path of ${target} under src. Rename the key and the imports that use it.`,
      ];
    }

    return key.includes("*") || hasFile(target)
      ? []
      : [`${name}: "${key}" points at ${target}, which doesn't exist. Remove the export.`];
  });

  return [...order, ...entries];
}

describe("an import path names its file", () => {
  it("rejects a key that is an alias of its file", () => {
    const manifest = {
      exports: { "./audio/speech-clip": "./src/audio/request-speech-clip.ts" },
      name: "@zoonk/core",
    };

    expect(exportPathProblems(manifest, () => true)).toStrictEqual([
      '@zoonk/core: "./audio/speech-clip" must be "./audio/request-speech-clip", the path of ./src/audio/request-speech-clip.ts under src. Rename the key and the imports that use it.',
    ]);
  });

  it("accepts keys that are their file's path, a pattern included", () => {
    const manifest = {
      exports: {
        "./messages/*.po": "./messages/*.po",
        "./shell/learn-bar": "./src/shell/learn-bar.tsx",
        "./shell/use-tab": "./src/shell/use-tab.ts",
      },
      name: "@zoonk/learn",
    };

    expect(exportPathProblems(manifest, () => true)).toStrictEqual([]);
  });

  it("accepts a key that leaves out a folder's index file", () => {
    const manifest = {
      exports: { ".": "./src/index.ts", "./prisma/seed": "./src/prisma/seed/index.ts" },
      name: "@zoonk/db",
    };

    expect(exportPathProblems(manifest, () => true)).toStrictEqual([]);
  });

  it("accepts a key kept on purpose, such as generated output", () => {
    const manifest = {
      exports: { "./enums": "./src/generated/prisma/enums.ts" },
      name: "@zoonk/db",
    };

    expect(exportPathProblems(manifest, () => true)).toStrictEqual([]);
  });

  it("rejects exports that aren't sorted, so two branches rarely add at the same line", () => {
    const exports = Object.fromEntries([
      ["./gateway", "./src/gateway.ts"],
      ["./evaluate/classify", "./src/evaluate/classify.ts"],
    ]);

    const manifest = { exports, name: "@zoonk/ai" };

    expect(exportPathProblems(manifest, () => true)).toStrictEqual([
      '@zoonk/ai: "./evaluate/classify" is out of order. Keep the exports sorted by key.',
    ]);
  });

  it("rejects an export whose file is gone", () => {
    const manifest = { exports: { "./gateway": "./src/gateway.ts" }, name: "@zoonk/ai" };

    expect(exportPathProblems(manifest, () => false)).toStrictEqual([
      '@zoonk/ai: "./gateway" points at ./src/gateway.ts, which doesn\'t exist. Remove the export.',
    ]);
  });

  it.each(PACKAGES)("holds in packages/%s", (folder) => {
    const dir = join(ROOT, "packages", folder);

    const manifest = manifestSchema.parse(readManifestJson(folder));

    const hasFile = (target: string) =>
      statSync(join(dir, target), { throwIfNoEntry: false })?.isFile() === true;

    expect(exportPathProblems(manifest, hasFile)).toStrictEqual([]);
  });
});
