import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { github } from "./api.mts";
import { appRelease } from "./app-release.mts";
import { requiredEnv } from "./config.mts";
import { possibleProductionReleases, releaseRunsSchema } from "./production-release.mts";

/** Whether this release's builds can read the API as production answers now, and as it will once main is released. */
const tag = requiredEnv("GITHUB_REF_NAME");
appRelease(tag);

const runs = releaseRunsSchema.parse(
  await github("actions/workflows/production.yml/runs?event=release&per_page=100"),
).workflow_runs;

const releases = possibleProductionReleases(runs).map(({ run }) => run.head_branch);

if (releases.length === 0) {
  throw new Error(
    "No Production Release has succeeded, so there's no API to check these builds against.",
  );
}

execFileSync(
  "git",
  [
    "fetch",
    "--quiet",
    "--no-tags",
    "--depth=1",
    "origin",
    "+refs/heads/main:refs/remotes/origin/main",
    ...releases.map((release) => `+refs/tags/${release}:refs/tags/${release}`),
  ],
  { stdio: "inherit" },
);

const failed = [...new Set([...releases, "origin/main"])].filter((ref) => {
  process.stdout.write(`Checking ${tag} against ${ref}\n`);
  const script = join(import.meta.dirname, "store-contract.mts");
  const args = [script, "--candidate", tag, "--against", ref];
  return spawnSync(process.execPath, args, { stdio: "inherit" }).status !== 0;
});

if (failed.length > 0) {
  throw new Error(
    `${tag}'s apps can't read the API at ${failed.join(" or ")}. Submit a newer release instead.`,
  );
}
