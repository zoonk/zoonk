import { execFileSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { getCIRuns, waitFor } from "./api.mts";
import { requiredEnv } from "./config.mts";

const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
await appendFile(requiredEnv("GITHUB_ENV"), `DEPLOY_SHA=${sha}\n`);

/**
 * Any passing CI run of this exact commit is enough, so a release tagged on a commit `main` already
 * passed starts at once instead of waiting for the tag's own run to decide it can skip the suites.
 */
async function checkCI(): Promise<boolean | undefined> {
  const allRuns = await getCIRuns(sha);
  const runs = allRuns.filter((run) => run.event === "push" || run.event === "workflow_dispatch");

  const passed = runs.find((run) => run.status === "completed" && run.conclusion === "success");

  if (passed) {
    process.stdout.write(`${sha} passed CI (run ${passed.id})\n`);
    return true;
  }

  const [latest] = runs;

  if (latest && runs.every((run) => run.status === "completed")) {
    throw new Error(`${sha} failed CI (run ${latest.id})`);
  }

  process.stdout.write(`Waiting for CI on ${sha}\n`);
  return undefined;
}

await waitFor({
  check: checkCI,
  description: `CI on ${sha}; outside main, push its v* tag or run CI manually`,
});
