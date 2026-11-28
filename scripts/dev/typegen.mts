import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const OUTPUTS = [".next/types/routes.d.ts", "next-env.d.ts"];
const STAMP = ".next/types/.inputs";

/** Route types follow the app folder's file names, the config and the installed Next.js. */
export function routeTypeInputs(directory: string): string {
  const hash = createHash("sha256");
  const next = createRequire(join(directory, "package.json")).resolve("next/package.json");
  hash.update(realpathSync(next));
  hash.update(readFileSync(join(directory, "next.config.ts")));

  for (const file of readdirSync(join(directory, "src/app"), { recursive: true })
    .map(String)
    .toSorted()) {
    hash.update(`\0${file}`);
  }

  return hash.digest("hex");
}

function isCurrent(directory: string, inputs: string): boolean {
  const stamp = join(directory, STAMP);

  return (
    existsSync(stamp) &&
    readFileSync(stamp, "utf8") === inputs &&
    OUTPUTS.every((output) => existsSync(join(directory, output)))
  );
}

function typegen(directory: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(join(directory, "node_modules/.bin/next"), ["typegen"], {
      cwd: directory,
      stdio: ["ignore", "ignore", "inherit"],
    });

    child.on("close", (code) => resolve(code === 0));
  });
}

/**
 * Type-aware lint reads each Next.js app's generated route types, and a new worktree has none, so
 * lint reported hundreds of errors on route props. Apps whose routes didn't change are skipped.
 */
async function generateRouteTypes(root: string): Promise<string[]> {
  const apps = readdirSync(join(root, "apps")).filter((app) =>
    existsSync(join(root, "apps", app, "next.config.ts")),
  );

  const results = await Promise.all(
    apps.map(async (app) => {
      const directory = join(root, "apps", app);
      const inputs = routeTypeInputs(directory);

      if (isCurrent(directory, inputs)) {
        return true;
      }

      const generated = await typegen(directory);

      if (generated) {
        writeFileSync(join(directory, STAMP), inputs);
      }

      return generated;
    }),
  );

  return apps.filter((_, index) => !results[index]);
}

if (import.meta.main) {
  const failed = await generateRouteTypes(join(import.meta.dirname, "../.."));

  if (failed.length > 0) {
    process.stderr.write(`next typegen failed in ${failed.join(", ")}.\n`);
    process.exitCode = 1;
  }
}
