import { execFileSync } from "node:child_process";

/**
 * A store build reads the API with the contract it was built from. Built from a commit whose contract production doesn't
 * serve yet, it can't read an answer that lacks a field that commit added, and learners see screens that don't load.
 * Production runs the latest published release, so a store build's contract must be that release's.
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

if (import.meta.main) {
  const [contract] = process.argv.slice(2);

  if (!contract) {
    throw new Error("Name the contract the build reads, from the repository root.");
  }

  const root = run("git", ["rev-parse", "--show-toplevel"]);
  const release = run("gh", ["release", "view", "--json", "tagName", "--jq", ".tagName"], root);

  run(
    "git",
    ["fetch", "--quiet", "--no-tags", "origin", `refs/tags/${release}:refs/tags/${release}`],
    root,
  );

  if (readsServedContract({ contract, release, root })) {
    process.stdout.write(`${contract} matches ${release}, the release production runs.\n`);
  } else {
    process.stderr.write(
      `error: ${contract} differs from ${release}, the release production runs, so this build couldn't read production's answers. Build from ${release} (git checkout ${release}), or publish a release of this commit first.\n`,
    );

    process.exitCode = 1;
  }
}
