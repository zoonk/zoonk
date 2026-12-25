import { execFile } from "node:child_process";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");

/** The type check exits with an error code when it finds something, so only a run cut short is a failure. */
function typeErrors(project: string): Promise<string[]> {
  const args = ["--noEmit", "--pretty", "false", "--exactOptionalPropertyTypes", "-p", project];
  const options = { cwd: ROOT, maxBuffer: Number.POSITIVE_INFINITY };

  return new Promise((done, reject) => {
    execFile(join(ROOT, "node_modules/.bin/tsrs"), args, options, (error, stdout, stderr) => {
      const cutShort = error && (typeof error.code !== "number" || !stdout);

      if (cutShort || /^error TS/mu.test(stdout)) {
        reject(new Error(`tsrs couldn't check ${project}: ${stderr || stdout}`, { cause: error }));
      } else {
        done(stdout.split(/\n(?=\S)/u));
      }
    });
  });
}

/**
 * What lint's own type check can't see in a package:
 *
 * - An error in the route types Next.js generates, which lint skips: a page with no default export, or
 *   a route handler with a wrong return type.
 * - A filter value that may be undefined, which only `exactOptionalPropertyTypes` reports. That option
 *   reports much else, but only a filter's type holds Drizzle's `EmptyFilter`, a unique symbol.
 */
export async function packageTypeProblems(project: string): Promise<string[]> {
  const errors = await typeErrors(project);

  return errors.flatMap((error) => {
    const place = /^(?<file>.+?)\((?<line>\d+),\d+\): error /u.exec(error)?.groups;

    if (!place) {
      return [];
    }

    if (place.file?.includes("/.next/")) {
      return [error];
    }

    return /Type 'undefined' is not assignable to type '[^']*\bunique symbol\b/u.test(error)
      ? [
          `${relative(ROOT, resolve(ROOT, place.file ?? ""))}:${place.line}: this filter may be undefined, which throws or reads every row when the query runs. Make it required (\`foundRow(row).id\`), or leave the condition out: \`...(id && { id })\`.`,
        ]
      : [];
  });
}

if (import.meta.main) {
  const problems = await packageTypeProblems(process.cwd());

  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
  }
}
