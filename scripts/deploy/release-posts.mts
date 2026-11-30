import { readFile } from "node:fs/promises";
import { z } from "zod";
import { github } from "./api.mts";
import { requiredEnv } from "./config.mts";

const POSTS_PATH = "apps/blog/src/app/posts.json";

const postsSchema = z.array(z.object({ id: z.string(), title: z.string() }));

type Post = z.infer<typeof postsSchema>[number];

const releaseRunsSchema = z.object({
  workflow_runs: z.array(
    z.object({
      conclusion: z.string().nullable(),
      head_branch: z.string(),
      html_url: z.string(),
      status: z.string(),
    }),
  ),
});

type ReleaseRun = z.infer<typeof releaseRunsSchema>["workflow_runs"][number];

type Version = [number, number, number];

function parseVersion(text: string, pattern: RegExp): Version | null {
  const groups = pattern.exec(text)?.groups;

  if (!groups) {
    return null;
  }

  return [Number(groups.major), Number(groups.minor), Number(groups.patch ?? 0)];
}

function releasePostVersion(title: string): Version | null {
  return parseVersion(title, /^Zoonk (?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?:/u);
}

function tagVersion(tag: string): Version | null {
  return parseVersion(tag, /^v(?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?$/u);
}

function compareVersions(left: Version, right: Version): number {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function isRunForMinor({ run, version }: { run: ReleaseRun; version: Version }): boolean {
  const tag = tagVersion(run.head_branch);
  return tag !== null && tag[0] === version[0] && tag[1] === version[1];
}

function newestVersion(versions: Version[]): Version | null {
  return versions.toSorted(compareVersions).at(-1) ?? null;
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
  deployed,
  post,
  runs,
  version,
}: {
  deployed: Version | null;
  post: Post;
  runs: ReleaseRun[];
  version: Version;
}): string {
  const newest = deployed ? `v${deployed.join(".")}` : "no release";
  const run = runs.find((item) => isRunForMinor({ run: item, version }));

  return `"${post.title}" (${post.id}) announces a release production doesn't have: production's newest deployed release is ${newest}, and ${runOutcome(run)}.`;
}

/**
 * A release post must not go live before production serves the release it announces. Production
 * has a version once a Production Release run for that version, or a newer one, succeeded.
 */
async function assertReleasePostsLive(posts: Post[]): Promise<void> {
  const releasePosts = posts.flatMap((post) => {
    const version = releasePostVersion(post.title);
    return version ? [{ post, version }] : [];
  });

  if (releasePosts.length === 0) {
    return;
  }

  const { workflow_runs: runs } = releaseRunsSchema.parse(
    await github("actions/workflows/production.yml/runs?event=release&per_page=100"),
  );

  const deployed = newestVersion(
    runs
      .filter((run) => run.conclusion === "success")
      .map((run) => tagVersion(run.head_branch))
      .filter((version) => version !== null),
  );

  const ahead = releasePosts.filter(
    ({ version }) => deployed === null || compareVersions(version, deployed) > 0,
  );

  if (ahead.length > 0) {
    const reasons = ahead.map(({ post, version }) =>
      aheadMessage({ deployed, post, runs, version }),
    );

    throw new Error(
      `${reasons.join("\n")}\nPublish the announcement only after that version's Production Release succeeds, then run this check again.`,
    );
  }

  process.stdout.write(
    `Production has every release the blog announces (newest: v${deployed?.join(".")})\n`,
  );
}

async function readPosts(): Promise<Post[]> {
  return postsSchema.parse(JSON.parse(await readFile(POSTS_PATH, "utf8")));
}

const contentsSchema = z.object({ content: z.string() });

async function readBasePosts(): Promise<Post[]> {
  const response = contentsSchema.parse(
    await github(`contents/${POSTS_PATH}?ref=${requiredEnv("BASE_SHA")}`),
  );

  return postsSchema.parse(JSON.parse(Buffer.from(response.content, "base64").toString("utf8")));
}

function isNewOrRetitled({ base, post }: { base: Post[]; post: Post }): boolean {
  return !base.some((item) => item.id === post.id && item.title === post.title);
}

/** Checks the release posts a pull request adds or retitles, so a post already on main doesn't fail unrelated PRs. */
export async function assertPullRequestReleasePostsLive(): Promise<void> {
  const [posts, base] = await Promise.all([readPosts(), readBasePosts()]);
  await assertReleasePostsLive(posts.filter((post) => isNewOrRetitled({ base, post })));
}

export async function assertBlogReleasePostsLive(): Promise<void> {
  await assertReleasePostsLive(await readPosts());
}
