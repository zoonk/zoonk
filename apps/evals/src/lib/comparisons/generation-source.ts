import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { hash, hashJson } from "./identity";

const root = path.resolve(import.meta.dirname, "../../../../..");
const evalsDir = path.join(root, "apps", "evals");
const tasksDir = path.join(evalsDir, "src", "tasks");

function packageName(specifier: string) {
  return specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");
}

function installedVersion(name: string, from: string): string | null {
  const file = path.join(from, "node_modules", name, "package.json");

  if (existsSync(file)) {
    return (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;
  }

  const parent = path.dirname(from);
  return parent === from ? null : installedVersion(name, parent);
}

// A resumed comparison can reach a case it has never rendered. Pin the code its task generates
// with (the task's own module graph and the installed versions of the packages it imports) before
// the first call, so that case cannot silently introduce a new prompt version, while edits
// elsewhere in the repository leave the comparison resumable.
export async function generationSourceHash(taskId: string) {
  const packages = new Map<string, string | null>();

  const { metafile } = await build({
    absWorkingDir: evalsDir,
    bundle: true,
    conditions: ["react-server"],
    entryPoints: [path.join(tasksDir, taskId, "task.ts")],
    format: "esm",
    loader: { ".md": "text" },
    logLevel: "silent",
    metafile: true,
    platform: "node",
    plugins: [
      {
        name: "generation-source",
        setup(source) {
          // Cases are frozen with the comparison and scorers run after generation.
          // oxlint-disable-next-line require-unicode-regexp -- esbuild filters are Go regular expressions, which take no flags.
          source.onResolve({ filter: /(?:cases|scorer)$/ }, ({ importer }) =>
            importer.startsWith(tasksDir) ? { external: true } : null,
          );

          // oxlint-disable-next-line require-unicode-regexp -- esbuild filters are Go regular expressions, which take no flags.
          source.onResolve({ filter: /^[^./#]/ }, ({ path: specifier, resolveDir }) => {
            if (specifier.startsWith("@zoonk/") || specifier.startsWith("@/")) {
              return null;
            }

            if (!specifier.startsWith("node:")) {
              const name = packageName(specifier);
              packages.set(name, installedVersion(name, resolveDir));
            }

            return { external: true };
          });
        },
      },
    ],
    tsconfig: path.join(evalsDir, "tsconfig.json"),
    write: false,
  });

  const files = Object.keys(metafile.inputs).map((file) => {
    const absolute = path.join(evalsDir, file);
    return [path.relative(root, absolute), hash(readFileSync(absolute))] as const;
  });

  return hashJson({ files: Object.fromEntries(files), packages: Object.fromEntries(packages) });
}
