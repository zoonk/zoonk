import { execFileSync } from "node:child_process";
import { glob, readFile } from "node:fs/promises";
import { z } from "zod";
import { github } from "./api.mts";

const BLOG_APP = "apps/blog/src/app";

const ANNOUNCEMENT =
  /(?:^# |title"?:\s*")(?<title>Zoonk (?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?:[^"\n]*)/gmu;

const releaseRunsSchema = z.object({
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

type ReleaseRun = z.infer<typeof releaseRunsSchema>["workflow_runs"][number];

type Version = [number, number, number];

type Announcement = { path: string; title: string; version: Version };

function isAnnouncementFile(path: string): boolean {
  return path === `${BLOG_APP}/posts.json` || path.endsWith(".mdx");
}

function toAnnouncement({ match, path }: { match: RegExpMatchArray; path: string }): Announcement {
  const groups = match.groups ?? {};

  return {
    path,
    title: groups.title ?? "",
    version: [Number(groups.major), Number(groups.minor), Number(groups.patch ?? 0)],
  };
}

/** Release titles in the index (`posts.json`) and in a post's page (its H1 and metadata). */
function announcementsIn({ content, path }: { content: string; path: string }): Announcement[] {
  const announcements = [...content.matchAll(ANNOUNCEMENT)].map((match) =>
    toAnnouncement({ match, path }),
  );

  return [...new Map(announcements.map((item) => [item.title, item])).values()];
}

function tagVersion(tag: string): Version | null {
  const groups = /^v(?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?$/u.exec(tag)?.groups;
  return groups ? [Number(groups.major), Number(groups.minor), Number(groups.patch ?? 0)] : null;
}

function compareVersions(left: Version, right: Version): number {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function isRunForMinor({ run, version }: { run: ReleaseRun; version: Version }): boolean {
  const tag = tagVersion(run.head_branch);
  return tag !== null && tag[0] === version[0] && tag[1] === version[1];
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
 * Apps deploy one by one, so an attempt that started after the last success and didn't succeed may
 * have moved some apps to its release. Production counts as the oldest release it may run.
 */
function productionRelease(runs: ReleaseRun[]): { attempt: Attempt; certain: boolean } | null {
  const attempts = runs.flatMap((run) => toAttempt(run)).toSorted(newestAttemptFirst);
  const lastSuccess = attempts.findIndex(({ run }) => run.conclusion === "success");

  if (lastSuccess === -1) {
    return null;
  }

  const possible = attempts.slice(0, lastSuccess + 1);
  const oldest = possible.toSorted(oldestVersionFirst).at(0);

  return oldest ? { attempt: oldest, certain: possible.length === 1 } : null;
}

function runOutcome(run: ReleaseRun | undefined): string {
  if (!run) {
    return "no release for that version has started deploying";
  }

  if (run.status !== "completed") {
    return `${run.head_branch}'s Production Release is still running (${run.html_url})`;
  }

  return `${run.head_branch}'s Production Release ended in ${run.conclusion ?? "no result"} (${run.html_url})`;
}

function aheadMessage({
  announcement,
  deployed,
  runs,
}: {
  announcement: Announcement;
  deployed: string;
  runs: ReleaseRun[];
}): string {
  const run = runs.find((item) => isRunForMinor({ run: item, version: announcement.version }));
  return `"${announcement.title}" (${announcement.path}) announces a release production doesn't have: production ${deployed}, and ${runOutcome(run)}.`;
}

/** A release post must not go live before production serves the release it announces. */
async function assertAnnouncementsLive(announcements: Announcement[]): Promise<void> {
  if (announcements.length === 0) {
    return;
  }

  const { workflow_runs: runs } = releaseRunsSchema.parse(
    await github("actions/workflows/production.yml/runs?event=release&per_page=100"),
  );

  const production = productionRelease(runs);
  const version = production?.attempt.version ?? null;
  const tag = production?.attempt.run.head_branch ?? "no release";
  const deployed = production?.certain === false ? `may still run ${tag}` : `runs ${tag}`;

  const ahead = announcements.filter(
    (announcement) => version === null || compareVersions(announcement.version, version) > 0,
  );

  if (ahead.length > 0) {
    const reasons = ahead.map((announcement) => aheadMessage({ announcement, deployed, runs }));

    throw new Error(
      `${reasons.join("\n")}\nPublish the announcement only after that version's Production Release succeeds, then run this check again.`,
    );
  }

  process.stdout.write(`Production ${deployed}, and no release post announces a newer release\n`);
}

async function readAnnouncements(path: string): Promise<Announcement[]> {
  return announcementsIn({ content: await readFile(path, "utf8"), path });
}

function baseContent(path: string): string {
  try {
    return execFileSync("git", ["show", `HEAD^1:${path}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
}

async function addedAnnouncements(path: string): Promise<Announcement[]> {
  const base = new Set(
    announcementsIn({ content: baseContent(path), path }).map(({ title }) => title),
  );

  const head = await readAnnouncements(path);
  return head.filter(({ title }) => !base.has(title));
}

/**
 * Checks only what the pull request adds, so a post already on main doesn't fail unrelated PRs.
 * A pull request's CI checks out its merge commit, whose first parent is the base branch.
 */
export async function assertPullRequestReleasePostsLive(): Promise<void> {
  const changed = execFileSync(
    "git",
    ["diff", "--name-only", "--diff-filter=AMR", "HEAD^1", "HEAD", "--", BLOG_APP],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter((path) => isAnnouncementFile(path));

  const added = await Promise.all(changed.map((path) => addedAnnouncements(path)));
  await assertAnnouncementsLive(added.flat());
}

export async function assertBlogReleasePostsLive(): Promise<void> {
  const paths = [
    `${BLOG_APP}/posts.json`,
    ...(await Array.fromAsync(glob(`${BLOG_APP}/**/*.mdx`))),
  ];

  const announcements = await Promise.all(paths.map((path) => readAnnouncements(path)));
  await assertAnnouncementsLive(announcements.flat());
}
