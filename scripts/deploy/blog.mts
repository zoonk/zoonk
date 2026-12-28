import { z } from "zod";
import { getTeamSlug, vercel } from "./api.mts";
import { getBuildEnv, requiredEnv } from "./config.mts";
import { assertPullRequestOpen, getAppUrl, waitForDeployment } from "./deployment.mts";
import { assertBlogReleasePostsLive } from "./release-posts.mts";

export async function deployBlog(target: "preview" | "production"): Promise<void> {
  await (target === "preview" ? assertPullRequestOpen() : assertBlogReleasePostsLive());

  const env =
    target === "preview" && process.env.PREVIEW_DATABASE_APPS === "true"
      ? {
          NEWSLETTER_SIGNUP_SECRET: requiredEnv("NEWSLETTER_SIGNUP_SECRET"),
          NEXT_PUBLIC_API_URL: getAppUrl({ app: "api", target, teamSlug: await getTeamSlug() }),
        }
      : undefined;

  const response = await vercel({
    body: {
      build: { env: { ...getBuildEnv({ fromNothing: true }), ...env } },
      env,
      gitSource: {
        ref: requiredEnv("DEPLOY_REF"),
        repoId: requiredEnv("GITHUB_REPOSITORY_ID"),
        sha: requiredEnv("DEPLOY_SHA"),
        type: "github",
      },
      name: "zoonk-blog",
      project: requiredEnv("VERCEL_PROJECT_ID_BLOG"),
      ...(target === "production" ? { target } : {}),
    },
    method: "POST",
    path: "/v13/deployments",
    query: { forceNew: "1" },
  });

  const deployment = z.object({ id: z.string() }).parse(response);

  await waitForDeployment({
    app: "blog",
    id: deployment.id,
    onDomain: target === "production",
    target,
  });
}
