import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { hash, hashJson } from "./identity";

const evalsDir = process.cwd();
const root = path.resolve(evalsDir, "../..");
const tasksDir = path.join(evalsDir, "src", "tasks");
const dataDir = path.join(evalsDir, "data");

function filesIn(dir: string) {
  return existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
    : [];
}

// A task reads its images from datasets/images/<task> and its clips from the data/ folder its own
// files name.
function fixturesFor(taskId: string) {
  const sources = filesIn(path.join(tasksDir, taskId))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");

  const clipDirs = existsSync(dataDir)
    ? readdirSync(dataDir).filter((name) => sources.includes(`"${name}"`))
    : [];

  return [
    path.join(evalsDir, "datasets", "images", taskId),
    ...clipDirs.map((name) => path.join(dataDir, name)),
  ].flatMap((dir) => filesIn(dir));
}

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

/** The task's own module graph and the installed versions of the packages it imports. */
async function taskModuleGraph(taskId: string) {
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

  return {
    files: Object.keys(metafile.inputs).map((file) => path.join(evalsDir, file)),
    inputs: metafile.inputs,
    packages,
  };
}

/**
 * The prompt text the task sends, as paths from the repository root: what its own files reach,
 * without passing through another eval task's files, whose helpers it may borrow without running
 * that task's pipeline.
 */
export async function taskPromptFiles(taskId: string): Promise<string[]> {
  const { inputs } = await taskModuleGraph(taskId);
  const own = path.relative(evalsDir, path.join(tasksDir, taskId));
  const otherTask = (file: string) => file.startsWith("src/tasks/") && !file.startsWith(`${own}/`);
  const reached = new Set(Object.keys(inputs).filter((file) => file.startsWith(`${own}/`)));
  const queue = [...reached];

  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    for (const { path: imported } of inputs[file]?.imports ?? []) {
      if (!reached.has(imported) && !otherTask(imported)) {
        reached.add(imported);
        queue.push(imported);
      }
    }
  }

  return [...reached]
    .map((file) => path.relative(root, path.join(evalsDir, file)))
    .filter((file) => file.startsWith("packages/ai/src/") && file.endsWith(".md"))
    .toSorted();
}

// A resumed comparison can reach a case it has never rendered. Pin what its task generates with (the
// task's own module graph, the installed versions of the packages it imports, and the image and
// audio fixtures it reads at run time) before the first call, so that case cannot silently
// introduce a new prompt version, while edits elsewhere in the repository leave it resumable.
export async function generationSourceHash(taskId: string) {
  const { files: modules, packages } = await taskModuleGraph(taskId);

  const files = [...modules, ...fixturesFor(taskId)].map(
    (file) => [path.relative(root, file), hash(readFileSync(file))] as const,
  );

  return hashJson({ files: Object.fromEntries(files), packages: Object.fromEntries(packages) });
}
