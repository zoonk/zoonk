import { execFileSync } from "node:child_process";
import { glob, readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertBlogReleasePostsLive, assertPullRequestReleasePostsLive } from "./release-posts.mts";

vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));
vi.mock("node:fs/promises", () => ({ glob: vi.fn(), readFile: vi.fn() }));

const RUN_URL = "https://github.com/zoonk/zoonk/actions/runs";
const INDEX = "apps/blog/src/app/posts.json";
const PAGE_2_6 = "apps/blog/src/app/(post)/2026/zoonk-2-6/page.mdx";
const ESSAY = "apps/blog/src/app/(post)/2026/learning-anything/page.mdx";

function index(titles: string[]): string {
  return JSON.stringify(titles.map((title) => ({ title })));
}

function page(title: string): string {
  return `export const metadata = {\n  title: "${title}",\n};\n\n# ${title}\n`;
}

type Run = {
  conclusion: string | null;
  head_branch: string;
  run_started_at?: string;
  status?: string;
};

function run({
  conclusion,
  head_branch,
  run_started_at = "2026-11-01T00:00:00Z",
  status = "completed",
}: Run) {
  return { conclusion, head_branch, html_url: `${RUN_URL}/${head_branch}`, run_started_at, status };
}

function intercept(runs: Run[]): URL[] {
  const requests: URL[] = [];

  vi.stubGlobal("fetch", (url: URL) => {
    requests.push(url);
    return Promise.resolve(Response.json({ workflow_runs: runs.map((item) => run(item)) }));
  });

  return requests;
}

function files(contents: Record<string, string>) {
  vi.mocked(readFile).mockImplementation((path) =>
    Promise.resolve(typeof path === "string" ? (contents[path] ?? "") : ""),
  );

  vi.mocked(glob).mockReturnValue(
    (async function* pages(): AsyncGenerator<string, undefined> {
      yield* Object.keys(contents).filter((path) => path.endsWith(".mdx"));
      return undefined;
    })(),
  );
}

function pullRequest({ base, changed }: { base: Record<string, string>; changed: string[] }) {
  vi.mocked(execFileSync).mockImplementation((_command, args) => {
    const [subcommand, target = ""] = args ?? [];

    if (subcommand === "diff") {
      return `${changed.join("\n")}\n`;
    }

    const content = base[target.replace("HEAD^1:", "")];

    if (content === undefined) {
      throw new Error("not in HEAD^1");
    }

    return content;
  });
}

beforeEach(() => {
  vi.stubEnv("GH_TOKEN", "test-github-token");
  vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe(assertBlogReleasePostsLive, () => {
  it("passes once a release of that version, or a newer one, is what production runs", async () => {
    files({
      [ESSAY]: page("Learning anything with Zoonk"),
      [INDEX]: index(["Zoonk 2.6: code", "Zoonk 2.5: lessons"]),
      [PAGE_2_6]: page("Zoonk 2.6: code"),
    });

    intercept([
      { conclusion: "success", head_branch: "v2.7" },
      { conclusion: "failure", head_branch: "v2.6.0" },
    ]);

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
  });

  it("counts a patch release of the announced version", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: "success", head_branch: "v2.6.1" },
      { conclusion: "failure", head_branch: "v2.6.0" },
    ]);

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
  });

  it("names the failed run when the announced release didn't deploy", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code", "Zoonk 2.5: lessons"]) });

    intercept([
      { conclusion: "failure", head_branch: "v2.6.0" },
      { conclusion: "success", head_branch: "v2.5.3" },
    ]);

    const check = assertBlogReleasePostsLive();

    await expect(check).rejects.toThrow("production may still run v2.5.3");

    await expect(check).rejects.toThrow(
      `v2.6.0's Production Release ended in failure (${RUN_URL}/v2.6.0)`,
    );

    await expect(check).rejects.not.toThrow("Zoonk 2.5");
  });

  it("holds a page that isn't in the index yet", async () => {
    files({ [INDEX]: index([]), [PAGE_2_6]: page("Zoonk 2.6: code") });
    intercept([{ conclusion: "success", head_branch: "v2.5.3" }]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow(`"Zoonk 2.6: code" (${PAGE_2_6})`);
  });

  it("follows a rollback to an older release", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: "success", head_branch: "v2.5.4" },
      { conclusion: "success", head_branch: "v2.6.0" },
    ]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow("production runs v2.5.4");
  });

  it("follows a rollback that reran an older release's run", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: "success", head_branch: "v2.6.0", run_started_at: "2026-11-30T17:00:00Z" },
      { conclusion: "success", head_branch: "v2.5.3", run_started_at: "2026-11-30T18:00:00Z" },
    ]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow("production runs v2.5.3");
  });

  it("holds a post while a failed rollback may have moved some apps back", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: "failure", head_branch: "v2.5", run_started_at: "2026-11-30T18:00:00Z" },
      { conclusion: "success", head_branch: "v2.6.0", run_started_at: "2026-11-30T17:00:00Z" },
    ]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow("production may still run v2.5");
  });

  it("refuses while the announced release is still deploying", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: null, head_branch: "v2.6.0", status: "in_progress" },
      { conclusion: "success", head_branch: "v2.5.3" },
    ]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow(
      "v2.6.0's Production Release is still running",
    );
  });

  it("refuses when no release of that version was published", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });
    intercept([{ conclusion: "success", head_branch: "v2.5.3" }]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow(
      "no release for that version has started deploying",
    );
  });

  it("doesn't count a release tag outside the version format", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: code"]) });

    intercept([
      { conclusion: "success", head_branch: "v2.6.0-rc.1" },
      { conclusion: "success", head_branch: "v2.5.3" },
    ]);

    await expect(assertBlogReleasePostsLive()).rejects.toThrow("production runs v2.5.3");
  });

  it("asks nothing of GitHub when no post announces a release", async () => {
    files({ [ESSAY]: page("Learning anything with Zoonk"), [INDEX]: index(["Learning"]) });
    const requests = intercept([]);

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });
});

describe(assertPullRequestReleasePostsLive, () => {
  it("checks the release post the pull request adds", async () => {
    files({
      [INDEX]: index(["Zoonk 2.6: code", "Zoonk 2.5: lessons"]),
      [PAGE_2_6]: page("Zoonk 2.6: code"),
    });

    pullRequest({ base: { [INDEX]: index(["Zoonk 2.5: lessons"]) }, changed: [INDEX, PAGE_2_6] });

    intercept([
      { conclusion: "failure", head_branch: "v2.6.0" },
      { conclusion: "success", head_branch: "v2.5.3" },
    ]);

    const check = assertPullRequestReleasePostsLive();

    await expect(check).rejects.toThrow(`(${INDEX})`);
    await expect(check).rejects.toThrow(`(${PAGE_2_6})`);
    await expect(check).rejects.not.toThrow("Zoonk 2.5");
  });

  it("asks nothing of GitHub when the pull request adds no release post", async () => {
    files({ [ESSAY]: page("Learning anything with Zoonk") });
    pullRequest({ base: {}, changed: [ESSAY, "apps/blog/src/components/cover.tsx"] });
    const requests = intercept([]);

    await expect(assertPullRequestReleasePostsLive()).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  it("leaves a release post already on main to the blog deploy", async () => {
    files({ [PAGE_2_6]: `${page("Zoonk 2.6: code")}\nA fixed typo.\n` });
    pullRequest({ base: { [PAGE_2_6]: page("Zoonk 2.6: code") }, changed: [PAGE_2_6] });
    const requests = intercept([]);

    await expect(assertPullRequestReleasePostsLive()).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  it("checks a post retitled to announce a newer release", async () => {
    files({ [INDEX]: index(["Zoonk 2.6: renamed"]) });
    pullRequest({ base: { [INDEX]: index(["Zoonk 2.5: lessons"]) }, changed: [INDEX] });
    intercept([{ conclusion: "success", head_branch: "v2.5.3" }]);

    await expect(assertPullRequestReleasePostsLive()).rejects.toThrow("Zoonk 2.6: renamed");
  });
});
