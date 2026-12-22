import { execFileSync } from "node:child_process";
import { possibleProductionReleases, releaseRunsSchema } from "./production-release.mts";

/**
 * A store build reads the API with the contract it was built from. Built from a commit whose contract production doesn't
 * serve, it can't read an answer that lacks a field that commit added, and learners see screens that don't load.
 */
export function readsServedContract({
  contract,
  release,
  root,
}: {
  contract: string;
  release: string;
  root: string;
}): boolean {
  try {
    execFileSync("git", ["diff", "--quiet", release, "--", contract], {
      cwd: root,
      stdio: "ignore",
    });

    return true;
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 1) {
      return false;
    }

    throw error;
  }
}

function run(command: string, args: string[], cwd?: string) {
  return execFileSync(command, args, { cwd, encoding: "utf8" }).trim();
}

/** Every release production may run: one once a release has deployed, more while one deploys or after one failed partway. */
function productionReleases(root: string): string[] {
  const runs = run(
    "gh",
    [
      "api",
      "repos/{owner}/{repo}/actions/workflows/production.yml/runs?event=release&per_page=100",
    ],
    root,
  );

  return possibleProductionReleases(releaseRunsSchema.parse(JSON.parse(runs)).workflow_runs).map(
    ({ run: { head_branch } }) => head_branch,
  );
}

if (import.meta.main) {
  const [contract] = process.argv.slice(2);

  if (!contract) {
    throw new Error("Name the contract the build reads, from the repository root.");
  }

  const root = run("git", ["rev-parse", "--show-toplevel"]);
  const releases = productionReleases(root);

  for (const release of releases) {
    run(
      "git",
      ["fetch", "--quiet", "--no-tags", "origin", `refs/tags/${release}:refs/tags/${release}`],
      root,
    );
  }

  const differing = releases.filter((release) => !readsServedContract({ contract, release, root }));
  const served = releases.join(" or ");

  if (releases.length > 0 && differing.length === 0) {
    process.stdout.write(
      `${contract} matches ${served}, what production runs. When you submit this build to its store, add it to apps/store-builds.json.\n`,
    );
  } else {
    process.stderr.write(
      releases.length === 0
        ? "error: no Production Release has succeeded, so there's no contract production serves to build from.\n"
        : `error: ${contract} differs from ${differing.join(" and ")}, and production ${releases.length === 1 ? "runs" : "may run"} ${served}, so this build couldn't read production's answers. Build from the release it last deployed (git checkout ${releases.at(-1)}), or release this commit first.\n`,
    );

    process.exitCode = 1;
  }
}
