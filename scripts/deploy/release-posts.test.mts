import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertBlogReleasePostsLive, assertPullRequestReleasePostsLive } from "./release-posts.mts";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));

const RUN_URL = "https://github.com/zoonk/zoonk/actions/runs";

const POST_2_5 = { id: "2026/zoonk-2-5", title: "Zoonk 2.5: hands-on lessons" };
const POST_2_6 = { id: "2026/zoonk-2-6", title: "Zoonk 2.6: 32 code languages" };
const ESSAY = { id: "2026/learning-anything", title: "Learning anything" };

type Run = { conclusion: string | null; head_branch: string; status?: string };

function run({ conclusion, head_branch, status = "completed" }: Run) {
  return { conclusion, head_branch, html_url: `${RUN_URL}/${head_branch}`, status };
}

function intercept({ base = [], runs }: { base?: object[]; runs: Run[] }): URL[] {
  const requests: URL[] = [];

  vi.stubGlobal("fetch", (url: URL) => {
    requests.push(url);

    if (url.pathname.includes("/contents/")) {
      return Promise.resolve(
        Response.json({ content: Buffer.from(JSON.stringify(base)).toString("base64") }),
      );
    }

    return Promise.resolve(Response.json({ workflow_runs: runs.map((item) => run(item)) }));
  });

  return requests;
}

function posts(items: object[]) {
  vi.mocked(readFile).mockResolvedValue(JSON.stringify(items));
}

beforeEach(() => {
  vi.stubEnv("GH_TOKEN", "test-github-token");
  vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
  vi.stubEnv("BASE_SHA", "base-sha");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe(assertBlogReleasePostsLive, () => {
  it("passes once a release of that version, or a newer one, deployed", async () => {
    posts([POST_2_6, POST_2_5, ESSAY]);

    intercept({
      runs: [
        { conclusion: "success", head_branch: "v2.7" },
        { conclusion: "failure", head_branch: "v2.6.0" },
        { conclusion: "success", head_branch: "v2.5.3" },
      ],
    });

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
  });

  it("counts a patch release of the announced version", async () => {
    posts([POST_2_6]);

    intercept({
      runs: [
        { conclusion: "success", head_branch: "v2.6.1" },
        { conclusion: "failure", head_branch: "v2.6.0" },
      ],
    });

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
  });

  it("names the failed run when the announced release didn't deploy", async () => {
    posts([POST_2_6, POST_2_5]);

    intercept({
      runs: [
        { conclusion: "failure", head_branch: "v2.6.0" },
        { conclusion: "success", head_branch: "v2.5.3" },
      ],
    });

    const check = assertBlogReleasePostsLive();
    await expect(check).rejects.toThrow("production's newest deployed release is v2.5.3");

    await expect(check).rejects.toThrow(
      `v2.6.0's Production Release ended in failure (${RUN_URL}/v2.6.0)`,
    );

    await expect(check).rejects.not.toThrow("zoonk-2-5");
  });

  it("refuses while the announced release is still deploying", async () => {
    posts([POST_2_6]);

    intercept({
      runs: [
        { conclusion: null, head_branch: "v2.6.0", status: "in_progress" },
        { conclusion: "success", head_branch: "v2.5.3" },
      ],
    });

    await expect(assertBlogReleasePostsLive()).rejects.toThrow(
      "v2.6.0's Production Release is still running",
    );
  });

  it("refuses when no release of that version was published", async () => {
    posts([POST_2_6]);
    intercept({ runs: [{ conclusion: "success", head_branch: "v2.5.3" }] });

    await expect(assertBlogReleasePostsLive()).rejects.toThrow(
      "no release for that version has started deploying",
    );
  });

  it("doesn't count a release tag outside the version format", async () => {
    posts([POST_2_6]);

    intercept({
      runs: [
        { conclusion: "success", head_branch: "v2.6.0-rc.1" },
        { conclusion: "success", head_branch: "v2.5.3" },
      ],
    });

    await expect(assertBlogReleasePostsLive()).rejects.toThrow("is v2.5.3");
  });

  it("asks nothing of GitHub when no post announces a release", async () => {
    posts([ESSAY]);
    const requests = intercept({ runs: [] });

    await expect(assertBlogReleasePostsLive()).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });
});

describe(assertPullRequestReleasePostsLive, () => {
  it("checks the release post the pull request adds", async () => {
    posts([POST_2_6, POST_2_5]);

    const requests = intercept({
      base: [POST_2_5],
      runs: [
        { conclusion: "failure", head_branch: "v2.6.0" },
        { conclusion: "success", head_branch: "v2.5.3" },
      ],
    });

    await expect(assertPullRequestReleasePostsLive()).rejects.toThrow("zoonk-2-6");
    expect(requests.map((url) => url.search)).toContain("?ref=base-sha");
  });

  it("leaves a release post already on main to the blog deploy", async () => {
    posts([ESSAY, POST_2_6, POST_2_5]);

    intercept({
      base: [POST_2_6, POST_2_5],
      runs: [{ conclusion: "failure", head_branch: "v2.6.0" }],
    });

    await expect(assertPullRequestReleasePostsLive()).resolves.toBeUndefined();
  });

  it("checks a post retitled to announce a newer release", async () => {
    posts([{ ...POST_2_5, title: "Zoonk 2.6: renamed" }]);

    intercept({ base: [POST_2_5], runs: [{ conclusion: "success", head_branch: "v2.5.3" }] });

    await expect(assertPullRequestReleasePostsLive()).rejects.toThrow("Zoonk 2.6: renamed");
  });
});
