import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  globSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";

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

  // `next dev` leaves route types of its own, which name deleted pages until `next typegen` clears them.
  if (existsSync(join(directory, ".next/dev/types"))) {
    return false;
  }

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

/** Lint and the type check read each Next.js app's generated route types, which a new worktree lacks. */
async function generateRouteTypes(root: string, only: string[]): Promise<string[]> {
  const apps = globSync(["apps/*/next.config.ts", "scripts/marketing/*/next.config.ts"], {
    cwd: root,
  })
    .map((config) => dirname(config))
    .filter((app) => only.length === 0 || only.includes(basename(app)));

  const results = await Promise.all(
    apps.map(async (app) => {
      const directory = join(root, app);

      if (isCurrent(directory, routeTypeInputs(directory))) {
        return true;
      }

      const generated = await typegen(directory);

      if (generated) {
        // Generating can add routes of its own: the API's workflow endpoints.
        writeFileSync(join(directory, STAMP), routeTypeInputs(directory));
      }

      return generated;
    }),
  );

  return apps.filter((_, index) => !results[index]);
}

if (import.meta.main) {
  const failed = await generateRouteTypes(
    join(import.meta.dirname, "../.."),
    process.argv.slice(2),
  );

  if (failed.length > 0) {
    process.stderr.write(`next typegen failed in ${failed.join(", ")}.\n`);
    process.exitCode = 1;
  }
}
