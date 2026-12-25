import { execFile } from "node:child_process";
import { join, relative, resolve } from "node:path";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");
const BIN = join(ROOT, "node_modules/.bin");

/** Three lanes, so at most three type-checks share the memory, about 1.5 GB each. */
const PROJECT_LANES = [
  ["apps/main", "packages/auth"],
  ["apps/api", "packages/db", "packages/testing"],
  ["apps/sites", "apps/brands", "apps/teams", "packages/core", "apps/admin"],
];

const labelSchema = z.object({ span: z.object({ line: z.number() }) });

const diagnosticSchema = z.object({
  filename: z.string(),
  help: z.string().optional(),
  labels: z.array(labelSchema),
  message: z.string(),
});

const lintReportSchema = z.object({
  diagnostics: z.array(diagnosticSchema),
  number_of_files: z.number().positive(),
});

/** Both tools exit with an error code when they find something, so only a run cut short is a failure. */
function outputOf(command: string, args: string[]): Promise<string> {
  const options = { cwd: ROOT, maxBuffer: Number.POSITIVE_INFINITY };

  return new Promise((done, reject) => {
    execFile(join(BIN, command), args, options, (error, stdout, stderr) => {
      if (error && (typeof error.code !== "number" || !stdout)) {
        reject(new Error(`${command} didn't finish: ${stderr}`, { cause: error }));
      } else {
        done(stdout);
      }
    });
  });
}

/** Comparisons with null of a value whose type has no null, such as a row that wasn't found. */
export async function nullCheckProblems(paths: string[]): Promise<string[]> {
  const config = join(import.meta.dirname, "query-traps.oxlintrc.json");
  const output = await outputOf("oxlint", ["-c", config, "-f", "json", ...paths]);

  return lintReportSchema
    .parse(JSON.parse(output))
    .diagnostics.filter(
      ({ help, message }) => message.includes("no overlap") && help?.includes("type `null`"),
    )
    .map(
      ({ filename, labels }) =>
        `${filename}:${labels[0]?.span.line}: this value is never null, so comparing it with null decides nothing. A missing row is undefined: write \`!row\`, or remove the comparison when the value always exists.`,
    );
}

/**
 * Filter values that may be undefined, which only `exactOptionalPropertyTypes` reports. That option
 * reports much else, but only a filter's type holds Drizzle's `EmptyFilter`, a unique symbol.
 */
export async function filterProblems(project: string): Promise<string[]> {
  const args = ["--noEmit", "--pretty", "false", "--exactOptionalPropertyTypes", "-p", project];
  const output = await outputOf("tsrs", args);

  if (/^error TS/mu.test(output)) {
    throw new Error(`tsrs couldn't check ${project}: ${output}`);
  }

  return output.split(/\n(?=\S)/u).flatMap((error) => {
    const place = /^(?<file>.+?)\((?<line>\d+),\d+\): error /u.exec(error)?.groups;

    return place &&
      /Type 'undefined' is not assignable to type '[^']*\bunique symbol\b/u.test(error)
      ? [
          `${relative(ROOT, resolve(ROOT, place.file ?? ""))}:${place.line}: this filter may be undefined, which throws or reads every row when the query runs. Make it required (\`foundRow(row).id\`), or leave the condition out: \`...(id && { id })\`.`,
        ]
      : [];
  });
}

async function filterProblemsInOrder(projects: string[]): Promise<string[]> {
  const problems: string[] = [];

  for (const project of projects) {
    // oxlint-disable-next-line no-await-in-loop -- Each type-check of a lane waits for the one before it.
    problems.push(...(await filterProblems(project)));
  }

  return problems;
}

if (import.meta.main) {
  const problems = await Promise.all([
    nullCheckProblems(["packages", "apps", "scripts"]),
    ...PROJECT_LANES.map((projects) => filterProblemsInOrder(projects)),
  ]);

  // Several projects read the same file, so they report it more than once.
  const unique = [...new Set(problems.flat())].toSorted();

  if (unique.length > 0) {
    process.stderr.write(`${unique.join("\n")}\n`);
    process.exitCode = 1;
  }
}
