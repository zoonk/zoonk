import { execFileSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { getCIRuns, waitFor } from "./api.mts";
import { requiredEnv } from "./config.mts";

const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
await appendFile(requiredEnv("GITHUB_ENV"), `DEPLOY_SHA=${sha}\n`);

/**
 * The newest finished CI run of this exact commit decides, so a release tagged on a commit `main`
 * already passed starts at once instead of waiting for the tag's own run to decide it can skip the
 * suites, while a newer run that failed (a manual re-run that found a broken base) still stops it.
 * GitHub lists runs newest first.
 */
async function checkCI(): Promise<boolean | undefined> {
  const runs = await getCIRuns(sha);

  const finished = runs.find(
    (run) =>
      (run.event === "push" || run.event === "workflow_dispatch") && run.status === "completed",
  );

  if (finished?.conclusion === "success") {
    process.stdout.write(`${sha} passed CI (run ${finished.id})\n`);
    return true;
  }

  if (finished) {
    throw new Error(`${sha} failed CI (run ${finished.id})`);
  }

  process.stdout.write(`Waiting for CI on ${sha}\n`);
  return undefined;
}

await waitFor({
  check: checkCI,
  description: `CI on ${sha}; outside main, push its v* tag or run CI manually`,
});
