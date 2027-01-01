import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { transform } from "sucrase";

/** Every app sits two folders below the root, and each traces the folders it runs (`next.config.ts`). */
const CORE_DIR = join(/* turbopackIgnore: true */ process.cwd(), "../../packages/core/src");

async function readScript(path: string): Promise<string> {
  const { code } = transform(await readFile(join(CORE_DIR, path), "utf8"), {
    disableESTransforms: true,
    transforms: ["typescript"],
  });

  return code.replaceAll(/^\s*import\b[^;]*;/gmu, "").replaceAll(/^\s*export\s/gmu, "");
}

/**
 * Scripts for a page, as one block of code. They run in a browser, so they're read from disk: a
 * bundler would rename what one calls in another. A name two of them declare is an error instead of
 * a mix-up.
 */
export async function readPageScripts(paths: readonly string[]): Promise<string> {
  const scripts = await Promise.all(paths.map((path) => readScript(path)));
  return scripts.join("\n");
}
