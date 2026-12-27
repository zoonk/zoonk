import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { transform } from "sucrase";

/** Every app sits two folders below the root, and the API traces this folder (`next.config.ts`). */
const SCRIPTS_DIR = join(process.cwd(), "../../packages/core/src/library/drawings/page/scripts");

const SCRIPTS = ["svg-path.ts", "flatten.ts", "measure.ts", "tight.ts"] as const;

async function readScript(name: string): Promise<string> {
  const { code } = transform(await readFile(join(SCRIPTS_DIR, name), "utf8"), {
    disableESTransforms: true,
    transforms: ["typescript"],
  });

  return code.replaceAll(/^\s*import\b[^;]*;/gmu, "").replaceAll(/^\s*export\s/gmu, "");
}

/**
 * The page's own scripts, as one. They run in a browser, so they're read from disk: a bundler would
 * rename what one calls in another.
 */
export async function loadPageScripts(): Promise<string> {
  const scripts = await Promise.all(SCRIPTS.map((name) => readScript(name)));

  return `globalThis.drawingPage = (() => {
${scripts.join("\n")}
return { flattenPage, hintsOfPage, measurePage, middlesOf };
})();`;
}
