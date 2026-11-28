import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");
const PACKAGES = ["ai", "core", "learn"];

const manifestSchema = z.object({ exports: z.record(z.string(), z.string()), name: z.string() });

type Manifest = z.infer<typeof manifestSchema>;

function pathKey(target: string): string {
  return target.replace(/^\.\/src\//u, "./").replace(/\.tsx?$/u, "");
}

function exportPathProblems({ exports, name }: Manifest, hasFile: (target: string) => boolean) {
  const keys = Object.keys(exports);
  const unsorted = keys.find((key, index) => index > 0 && key < String(keys[index - 1]));

  const order = unsorted
    ? [`${name}: "${unsorted}" is out of order. Keep the exports sorted by key.`]
    : [];

  const entries = Object.entries(exports).flatMap(([key, target]) => {
    if (key !== pathKey(target)) {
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

    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(dir, "package.json"), "utf8")),
    );

    const hasFile = (target: string) =>
      statSync(join(dir, target), { throwIfNoEntry: false })?.isFile() === true;

    expect(exportPathProblems(manifest, hasFile)).toStrictEqual([]);
  });
});
