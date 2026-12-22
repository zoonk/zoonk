import { z } from "zod";

export const releaseRunsSchema = z.object({
  workflow_runs: z.array(
    z.object({
      conclusion: z.string().nullable(),
      head_branch: z.string(),
      html_url: z.string(),
      run_started_at: z.string(),
      status: z.string(),
    }),
  ),
});

export type ReleaseRun = z.infer<typeof releaseRunsSchema>["workflow_runs"][number];

export type Version = [number, number, number];

export function tagVersion(tag: string): Version | null {
  const groups = /^v(?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?$/u.exec(tag)?.groups;
  return groups ? [Number(groups.major), Number(groups.minor), Number(groups.patch ?? 0)] : null;
}

export function compareVersions(left: Version, right: Version): number {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

type Attempt = { run: ReleaseRun; version: Version };

function toAttempt(run: ReleaseRun): Attempt[] {
  const version = tagVersion(run.head_branch);
  return version ? [{ run, version }] : [];
}

/** A rerun keeps its run's place in the list, so the newest attempt is found by when it started. */
function newestAttemptFirst(left: Attempt, right: Attempt): number {
  return right.run.run_started_at.localeCompare(left.run.run_started_at);
}

function oldestVersionFirst(left: Attempt, right: Attempt): number {
  return compareVersions(left.version, right.version);
}

/**
 * Apps deploy one by one, so an attempt that started after the last success and didn't succeed,
 * or hasn't finished, may have moved some apps to its release. These are the releases production may
 * run: the last success and every attempt since. Empty before any release succeeded.
 */
export function possibleProductionReleases(runs: ReleaseRun[]): Attempt[] {
  const attempts = runs.flatMap((run) => toAttempt(run)).toSorted(newestAttemptFirst);
  const lastSuccess = attempts.findIndex(({ run }) => run.conclusion === "success");
  return lastSuccess === -1 ? [] : attempts.slice(0, lastSuccess + 1);
}

/** Production counts as the oldest release it may run. */
export function productionRelease(
  runs: ReleaseRun[],
): { attempt: Attempt; certain: boolean } | null {
  const possible = possibleProductionReleases(runs);
  const oldest = possible.toSorted(oldestVersionFirst).at(0);
  return oldest ? { attempt: oldest, certain: possible.length === 1 } : null;
}
