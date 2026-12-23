import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import manifest from "../package.json" with { type: "json" };

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "dist");

/**
 * The package on npm: one JavaScript file, since Node runs no TypeScript from `node_modules`. It
 * starts from the companies' entry file, so no staff command is in it.
 */
await rm(OUT, { force: true, recursive: true });
await mkdir(OUT);

await build({
  bundle: true,
  entryPoints: [join(ROOT, "src/company/main.ts")],
  format: "esm",
  outfile: join(OUT, "zoonk.js"),
  platform: "node",
  target: "node24",
});

const bundled = await readFile(join(OUT, "zoonk.js"), "utf8");

if (bundled.includes("/staff/")) {
  throw new Error("The companies' command line pulled in a staff command: use a type-only import.");
}

const published = {
  bin: { zoonk: "zoonk.js" },
  bugs: "https://github.com/zoonk/zoonk/issues",
  description: "Run your company's Zoonk page from the terminal, or from your own AI.",
  engines: { node: ">=24" },
  files: ["zoonk.js"],
  homepage: "https://brands.zoonk.com/docs/command-line",
  license: "MIT",
  name: "zoonk",
  repository: { directory: "apps/cli", type: "git", url: "git+https://github.com/zoonk/zoonk.git" },
  type: "module",
  version: manifest.version,
};

await writeFile(join(OUT, "package.json"), `${JSON.stringify(published, null, 2)}\n`);

await Promise.all([
  cp(join(ROOT, "npm/README.md"), join(OUT, "README.md")),
  cp(join(ROOT, "../../LICENSE"), join(OUT, "LICENSE")),
]);
