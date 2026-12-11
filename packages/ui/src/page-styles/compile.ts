import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * The Tailwind CLI this package depends on, found from an app that uses it: Next compiles
 * `next.config.ts` and what it imports without `import.meta`.
 */
function tailwindCli(appRoot: string) {
  const ui = realpathSync(join(appRoot, "node_modules", "@zoonk", "ui"));
  const cli = createRequire(join(ui, "package.json")).resolve("@tailwindcss/cli/package.json");
  return join(dirname(cli), "dist/index.mjs");
}

/** Compiles a Tailwind entry into a minified sheet, as a build's own sheets are. */
async function compileSheet({
  appRoot,
  entry,
  out,
}: {
  appRoot: string;
  entry: string;
  out: string;
}) {
  await run(process.execPath, [tailwindCli(appRoot), "-i", entry, "-o", out, "--minify"], {
    cwd: dirname(entry),
  });

  return readFile(out, "utf8");
}

/** Compiles many entries a few at a time, one per core. */
export async function compileSheets({
  appRoot,
  sheets,
}: {
  appRoot: string;
  sheets: { entry: string; out: string }[];
}) {
  const results: string[] = [];
  const batch = availableParallelism();

  for (let start = 0; start < sheets.length; start += batch) {
    const compiles = sheets
      .slice(start, start + batch)
      .map((sheet) => compileSheet({ appRoot, entry: sheet.entry, out: sheet.out }));
    // oxlint-disable-next-line no-await-in-loop -- One compile per core keeps a shared machine responsive.
    results.push(...(await Promise.all(compiles)));
  }

  return results;
}
