import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { deployBlog } from "./blog.mts";
import { assertBlogReleasePostsLive } from "./release-posts.mts";

vi.mock("./release-posts.mts", () => ({ assertBlogReleasePostsLive: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("VERCEL_TOKEN", "test-vercel-token");
  vi.stubEnv("VERCEL_ORG_ID", "test-team");
  vi.stubEnv("VERCEL_PROJECT_ID_BLOG", "blog-project");
  vi.stubEnv("GH_TOKEN", "test-github-token");
  vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
  vi.stubEnv("GITHUB_REPOSITORY_ID", "924786497");
  vi.stubEnv("DEPLOY_SHA", "pushed-sha");
  vi.stubEnv("DEPLOY_REF", "main");
  vi.stubEnv("PR_NUMBER", "42");
  vi.stubEnv("PREVIEW_APPS", "blog");
  vi.stubEnv("GITHUB_STEP_SUMMARY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function intercept({
  prState = "open",
  readyState,
}: {
  prState?: string;
  readyState: string;
}): Record<string, unknown>[] {
  const submissions: Record<string, unknown>[] = [];

  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => {
    if (url.hostname === "api.github.com") {
      return Promise.resolve(Response.json({ state: prState }));
    }

    if (url.pathname === "/v2/teams/test-team") {
      return Promise.resolve(Response.json({ slug: "zoonk" }));
    }

    if (init.method === "POST") {
      submissions.push(
        z
          .record(z.string(), z.unknown())
          .parse(JSON.parse(typeof init.body === "string" ? init.body : "{}")),
      );

      return Promise.resolve(Response.json({ id: "blog-deployment" }));
    }

    return Promise.resolve(
      Response.json({ aliasAssigned: true, readyState, url: "blog.vercel.app" }),
    );
  });

  return submissions;
}

describe(deployBlog, () => {
  it("deploys the pushed commit to production and waits for its domain", async () => {
    const submissions = intercept({ readyState: "READY" });
    await deployBlog("production");

    expect(submissions).toHaveLength(1);

    expect(submissions[0]).toMatchObject({
      gitSource: { ref: "main", repoId: "924786497", sha: "pushed-sha", type: "github" },
      project: "blog-project",
      target: "production",
    });
  });

  it("deploys an open PR's commit as a preview, never to production", async () => {
    vi.stubEnv("DEPLOY_REF", "cw/new-post");
    const submissions = intercept({ readyState: "READY" });
    await deployBlog("preview");

    expect(submissions).toHaveLength(1);
    expect(submissions[0]).toMatchObject({ gitSource: { ref: "cw/new-post", sha: "pushed-sha" } });
    expect(submissions[0]).not.toHaveProperty("target");
    expect(submissions[0]).not.toHaveProperty("env");
    expect(submissions[0]).not.toHaveProperty("build.env.NEWSLETTER_SIGNUP_SECRET");
  });

  it("sends signups only to the API of the same PR, without giving the blog a database", async () => {
    vi.stubEnv("PREVIEW_APPS", "api, main, blog");
    vi.stubEnv("NEWSLETTER_SIGNUP_SECRET", "run-secret");
    const submissions = intercept({ readyState: "READY" });
    await deployBlog("preview");

    const env = {
      NEWSLETTER_SIGNUP_SECRET: "run-secret",
      NEXT_PUBLIC_API_URL: "https://zoonk-api-pr-42-zoonk.vercel.app",
    };

    expect(submissions[0]?.env).toStrictEqual(env);
    expect(submissions[0]).toMatchObject({ build: { env } });
  });

  it("starts no preview for a closed PR", async () => {
    const submissions = intercept({ prState: "closed", readyState: "READY" });

    await expect(deployBlog("preview")).rejects.toThrow("closed");
    expect(submissions).toHaveLength(0);
  });

  it("deploys nothing while a release post announces a release production doesn't have", async () => {
    vi.mocked(assertBlogReleasePostsLive).mockRejectedValueOnce(new Error("announces a release"));
    const submissions = intercept({ readyState: "READY" });

    await expect(deployBlog("production")).rejects.toThrow("announces a release");
    expect(submissions).toHaveLength(0);
  });

  it("fails when Vercel can't build it", async () => {
    intercept({ readyState: "ERROR" });

    await expect(deployBlog("production")).rejects.toThrow("Vercel blog deployment failed: ERROR");
  });
});
