import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";

const PACKAGES = resolve(import.meta.dirname, "../../packages");

const KEPT_KEYS: Record<string, Record<string, string>> = {
  "@zoonk/auth": { ".": "the package's main entry, src/auth.ts" },
  "@zoonk/db": { "./enums": "Prisma's generated output, which git ignores" },
  "@zoonk/mailer": { ".": "the package's main entry, src/client.ts" },
};

/** The packages whose list decides something: core's is the authorization boundary. */
const LISTED = new Set(["@zoonk/core", "@zoonk/learn", "@zoonk/ui"]);

const manifestSchema = z.looseObject({
  exports: z.record(z.string(), z.string()).optional(),
  name: z.string(),
});

export type ExportList = { exports: Record<string, string>; name: string };

function pathKey(target: string): string {
  const key = target.replace(/^\.\/src\//u, "./").replace(/\.tsx?$/u, "");
  return key === "./index" ? "." : key.replace(/\/index$/u, "");
}

export function exportListProblems(
  { exports, name }: ExportList,
  hasFile: (target: string) => boolean,
): string[] {
  const kept = KEPT_KEYS[name] ?? {};

  return Object.entries(exports).flatMap(([key, target]) => {
    if (LISTED.has(name) && /\*.*\.tsx?$/u.test(target) && key !== "./components/*") {
      return [`${name}: "${key}" exports new files automatically. List each one in this package.`];
    }

    if (!Object.hasOwn(kept, key) && key !== pathKey(target)) {
      return [
        `${name}: "${key}" must be "${pathKey(target)}", the path of ${target} under src. Rename the key and the imports that use it.`,
      ];
    }

    return key.includes("*") || hasFile(target)
      ? []
      : [`${name}: "${key}" points at ${target}, which doesn't exist. Remove the export.`];
  });
}

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() === true;
}

/** Sorted by key, so two branches rarely add an export at the same line. */
function sortExports(path: string): string[] {
  // The schema puts the keys it knows first, so what's written back is the file's own order.
  const written = z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(path, "utf8")));
  const manifest = manifestSchema.parse(written);

  if (!manifest.exports) {
    return [];
  }

  const keys = Object.keys(manifest.exports);
  const sorted = keys.toSorted();

  if (keys.some((key, index) => key !== sorted[index])) {
    const exports = Object.fromEntries(sorted.map((key) => [key, manifest.exports?.[key]]));
    writeFileSync(path, `${JSON.stringify({ ...written, exports }, null, 2)}\n`);
  }

  return exportListProblems({ exports: manifest.exports, name: manifest.name }, (target) =>
    isFile(join(path, "..", target)),
  );
}

if (import.meta.main) {
  const problems = readdirSync(PACKAGES)
    .map((folder) => join(PACKAGES, folder, "package.json"))
    .filter((path) => isFile(path))
    .flatMap((path) => sortExports(path));

  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
  }
}
