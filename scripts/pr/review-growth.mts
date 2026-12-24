import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

export type ReviewGrowth = { atReady: number; now: number };

const execFileAsync = promisify(execFile);

const ROOT = resolve(import.meta.dirname, "../..");

async function git(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: ROOT, encoding: "utf8" });

  return stdout.trim();
}

/** Lines `git diff --numstat` reports; binary files show `-` and count nothing. */
function numstatLines(numstat: string): number {
  return numstat
    .split("\n")
    .flatMap((line) => line.split("\t").slice(0, 2))
    .map(Number)
    .filter((count) => Number.isInteger(count))
    .reduce((total, count) => total + count, 0);
}

/** What the PR's diff would change at `sha`, leaving out what `.gitattributes` marks generated (eval results, lockfiles, catalogs). */
async function changedLines(base: string, sha: string): Promise<number> {
  const mergeBase = await git(["merge-base", base, sha]);

  return numstatLines(
    await git([
      "diff",
      "--numstat",
      mergeBase,
      sha,
      "--",
      ".",
      ":(exclude,attr:linguist-generated=true)",
    ]),
  );
}

// CI runs on every push, drafts included, so the last run started by the ready event names the head reviewers were shown; the minute after it covers a PR opened ready, whose first run starts just after it.
const READY_SLACK_MS = 60_000;

/** `readyAt` is the PR's latest move to ready, so work done after it went back to draft isn't counted as review fixes. */
export async function readReviewGrowth(input: {
  baseRef: string;
  gh: (args: string[]) => Promise<string>;
  headRef: string;
  headSha: string;
  number: number;
  readyAt: string;
  repository: string;
}): Promise<ReviewGrowth | null> {
  const before = new Date(Date.parse(input.readyAt) + READY_SLACK_MS).toISOString();

  const [runOutput] = await Promise.all([
    input.gh([
      "api",
      `repos/${input.repository}/actions/runs?branch=${encodeURIComponent(input.headRef)}&created=<=${before}&per_page=1`,
      "--jq",
      ".workflow_runs[0].head_sha // empty",
    ]),
    git([
      "fetch",
      "--quiet",
      "--no-write-fetch-head",
      "origin",
      input.baseRef,
      `pull/${input.number}/head`,
    ]),
  ]);

  const readyHead = runOutput.trim();

  if (readyHead === "") {
    return null;
  }

  const base = `origin/${input.baseRef}`;

  const [atReady, now] = await Promise.all([
    changedLines(base, readyHead),
    changedLines(base, input.headSha),
  ]);

  return { atReady, now };
}
