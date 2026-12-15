import {
  existsSync,
  globSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  symlinkSync,
} from "node:fs";
import { join, relative } from "node:path";
import { z } from "zod";

const store = "node_modules/.pnpm";
const manifest = z.object({ filePathMap: z.record(z.string(), z.string()) });

/** Prerendered pages link back to the same function. Read each manifest once, including .well-known. */
function* manifests(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      yield* manifests(path);
    } else if (entry.name === ".vc-config.json") {
      yield path;
    }
  }
}

function linkBuildPackages(keep: Set<string>) {
  // Vercel packs node_modules across the whole repo. Its cache glob records links without
  // following them, so leave each build-only package reachable at its original path. It still
  // walks every folder in the repo to match, so the packages go beside the repo, not inside it.
  const staging = mkdtempSync(join("..", ".build-deps-"));

  const packages = globSync(["*/node_modules/*", "*/node_modules/@*/*"], {
    cwd: store,
    withFileTypes: true,
  });

  for (const [index, entry] of packages.entries()) {
    const name = relative(store, entry.parentPath).split("/")[0];

    if (entry.isDirectory() && !entry.name.startsWith("@") && name && !keep.has(name)) {
      const source = join(entry.parentPath, entry.name);
      const destination = join(staging, String(index));
      renameSync(source, destination);
      symlinkSync(relative(entry.parentPath, destination), source);
    }
  }
}

function trimBuildCache(app: string) {
  const functions = join("apps", app, ".next/output/functions");

  if (!existsSync(functions)) {
    return;
  }

  const files = new Set<string>();

  for (const path of manifests(functions)) {
    const config = manifest.safeParse(JSON.parse(readFileSync(path, "utf8")));

    if (!config.success) {
      return;
    }

    for (const file of Object.values(config.data.filePathMap)) {
      files.add(file);
    }
  }

  const keep = new Set<string>();
  const targets = new Map<string, string>();

  for (const file of files) {
    const target = realpathSync.native(file);
    targets.set(file, target);

    for (const path of [file, relative(".", target)]) {
      const name = path.split("/")[2];

      if (path.startsWith(`${store}/`) && name) {
        keep.add(name);
      }
    }
  }

  if (keep.size === 0) {
    return;
  }

  linkBuildPackages(keep);

  for (const [file, target] of targets) {
    if (realpathSync.native(file) !== target) {
      throw new Error(`Vercel function file moved: ${file}`);
    }
  }

  process.stdout.write(
    `Kept ${keep.size} pnpm packages for ${files.size} Vercel function files.\n`,
  );
}

if (process.env.ZOONK_TRIM_BUILD_CACHE === "1" && process.argv[2]) {
  trimBuildCache(process.argv[2]);
}
