import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../..");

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

/** Oxlint exits with an error code when it finds something, so only a run cut short is a failure. */
function lintReport(paths: string[]): Promise<string> {
  const config = join(import.meta.dirname, "query-traps.oxlintrc.json");
  const args = ["-c", config, "-f", "json", ...paths];
  const options = { cwd: ROOT, maxBuffer: Number.POSITIVE_INFINITY };

  return new Promise((done, reject) => {
    execFile(join(ROOT, "node_modules/.bin/oxlint"), args, options, (error, stdout, stderr) => {
      if (error && (typeof error.code !== "number" || !stdout)) {
        reject(new Error(`oxlint didn't finish: ${stderr}`, { cause: error }));
      } else {
        done(stdout);
      }
    });
  });
}

/** Comparisons with null of a value whose type has no null, such as a row that wasn't found. */
export async function nullCheckProblems(paths: string[]): Promise<string[]> {
  return lintReportSchema
    .parse(JSON.parse(await lintReport(paths)))
    .diagnostics.filter(
      ({ help, message }) => message.includes("no overlap") && help?.includes("type `null`"),
    )
    .map(
      ({ filename, labels }) =>
        `${filename}:${labels[0]?.span.line}: this value is never null, so comparing it with null decides nothing. A missing row is undefined: write \`!row\`, or remove the comparison when the value always exists.`,
    );
}

if (import.meta.main) {
  const problems = await nullCheckProblems(["packages", "apps", "scripts"]);

  if (problems.length > 0) {
    process.stderr.write(`${problems.toSorted().join("\n")}\n`);
    process.exitCode = 1;
  }
}
