import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";

export const ROOT = resolve(import.meta.dirname, "../..");
const EXTENSIONS = ["", ".ts", ".tsx", ".mts", "/index.ts", "/index.tsx"];

export const relative = (file: string) => file.slice(ROOT.length + 1);

const manifestSchema = z.object({
  exports: z
    .record(z.string(), z.union([z.string(), z.object({ default: z.string().optional() })]))
    .default({}),
  name: z.string(),
});

type Exports = z.infer<typeof manifestSchema>["exports"];

const WORKSPACE_PACKAGES = new Map(
  readdirSync(join(ROOT, "packages")).flatMap((folder) => {
    const dir = join(ROOT, "packages", folder);
    const manifest = statSync(join(dir, "package.json"), { throwIfNoEntry: false });

    if (!manifest?.isFile()) {
      return [];
    }

    const { exports, name } = manifestSchema.parse(
      JSON.parse(readFileSync(join(dir, "package.json"), "utf8")),
    );

    return [[name, { dir, exports }] as const];
  }),
);

function findFile(path: string): string | undefined {
  return EXTENSIONS.map((extension) => path + extension).find((file) =>
    statSync(file, { throwIfNoEntry: false })?.isFile(),
  );
}

function exportTarget(exports: Exports, subpath: string): string | undefined {
  const target =
    exports[subpath] ??
    Object.entries(exports)
      .filter(([key]) => key.endsWith("/*") && subpath.startsWith(key.slice(0, -1)))
      .map(([key, value]) =>
        typeof value === "string" ? value.replace("*", subpath.slice(key.length - 1)) : value,
      )[0];

  return typeof target === "string" ? target : target?.default;
}

function findOwnFile({ app, from, specifier }: { app: string; from: string; specifier: string }) {
  if (specifier.startsWith(".")) {
    return findFile(resolve(dirname(from), specifier));
  }

  if (specifier.startsWith("@/")) {
    return findFile(join(ROOT, "apps", app, "src", specifier.slice(2)));
  }

  const name = /^@zoonk\/[^/]+/u.exec(specifier)?.[0];
  const workspacePackage = name ? WORKSPACE_PACKAGES.get(name) : undefined;

  if (!name || !workspacePackage) {
    return;
  }

  const target = exportTarget(workspacePackage.exports, `.${specifier.slice(name.length)}`);
  return target ? findFile(join(workspacePackage.dir, target)) : undefined;
}

/**
 * Our own files, the way the apps' bundler resolves them; a package from node_modules ends the walk.
 * One of ours it can't find fails the test, so a new kind of import can't slip past it.
 */
export function resolveSource(input: { app: string; from: string; specifier: string }) {
  const isOwn = /^(?:\.|@\/|@zoonk\/)/u.test(input.specifier);
  const file = isOwn ? findOwnFile(input) : undefined;

  if (isOwn && !file) {
    throw new Error(`Can't find ${input.specifier}, imported by ${relative(input.from)}`);
  }

  return file;
}
