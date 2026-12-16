import { createHmac } from "node:crypto";
import { appendFile } from "node:fs/promises";
import { z } from "zod";
import { github, vercel, waitFor } from "./api.mts";
import { BUILD_ENV, PROJECTS, requiredEnv } from "./config.mts";
import { sandboxManifest } from "./sandbox-manifest.mts";

type Target = "preview" | "staging" | "production";
type Project = (typeof PROJECTS)[number];

type CourseCacheAccess = { bypass: string | null; secret: string };

function getProject(app: Project["app"]): Project {
  const project = PROJECTS.find((candidate) => candidate.app === app);

  if (!project) {
    throw new Error(`Missing the ${app} project`);
  }

  return project;
}

/**
 * A preview's apps reach one another at aliases this deploy assigns, `<project>-pr-<number>-<team>.vercel.app`,
 * so every app knows the others' addresses before any of them builds. Vercel's own branch URL can't
 * be known ahead for a long branch name, which Vercel shortens in a way its docs don't spell out. The
 * apps trust preview origins by the team suffix.
 */
export function getAppUrl({
  app,
  target,
  teamSlug,
}: {
  app: Project["app"];
  target: Target;
  teamSlug: string;
}): string {
  if (target === "preview") {
    return `https://${getPreviewAlias({ app, teamSlug })}`;
  }

  const project = getProject(app);
  return `https://${target === "production" ? project.productionDomain : project.stagingDomain}`;
}

function getPreviewAlias({ app, teamSlug }: { app: Project["app"]; teamSlug: string }): string {
  return `${getProject(app).name}-pr-${requiredEnv("PR_NUMBER")}-${teamSlug}.vercel.app`;
}

async function getTeamSlug(): Promise<string> {
  const team = z
    .object({ slug: z.string() })
    .parse(await vercel({ path: `/v2/teams/${requiredEnv("VERCEL_ORG_ID")}` }));

  return team.slug;
}

/** Vercel never deletes a preview deployment that keeps a custom alias, so a closed PR drops its own. */
export async function removePreviewAliases(): Promise<void> {
  const teamSlug = await getTeamSlug();

  await Promise.all(
    PROJECTS.map((project) =>
      vercel({
        method: "DELETE",
        path: `/v2/aliases/${getPreviewAlias({ app: project.app, teamSlug })}`,
      }),
    ),
  );
}

const protectionBypassSchema = z.object({
  protectionBypass: z.record(z.string(), z.object({ scope: z.string() })).optional(),
});

/**
 * The secret comes from the PR database's address, so a run still working on a superseded API
 * deployment reaches the newer main app. Production and staging keep the projects' own values.
 */
async function getPreviewCacheAccess(): Promise<CourseCacheAccess> {
  const { protectionBypass = {} } = protectionBypassSchema.parse(
    await vercel({ path: `/v9/projects/${getProject("main").id}` }),
  );

  const bypass = Object.entries(protectionBypass).find(
    ([, value]) => value.scope === "automation-bypass",
  );

  const secret = createHmac("sha256", requiredEnv("DATABASE_URL"))
    .update("app-cache-secret")
    .digest("hex");

  return { bypass: bypass?.[0] ?? null, secret };
}

/**
 * Neon's URLs say `sslmode=require`, which pg 8 already treats as `verify-full` but warns about on
 * every boot, since pg 9 will stop verifying the certificate. Only the URL pg reads changes: Prisma's
 * CLI reads the unpooled one and would treat `verify-full` as `prefer`, falling back to plain TCP.
 */
function withVerifiedCertificate(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

const deploymentSchema = z.object({
  aliasAssigned: z.boolean().optional(),
  aliasError: z.unknown().optional(),
  readyState: z.string(),
  url: z.string(),
});

const deploymentPageSchema = z.object({
  deployments: z.array(
    z.object({
      meta: z
        .object({ ciPreviewPr: z.string().optional(), ciRunId: z.string().optional() })
        .optional(),
      target: z.string().nullable().optional(),
      uid: z.string(),
    }),
  ),
  pagination: z.object({ next: z.number().nullable().optional() }),
});

export async function assertPullRequestOpen(): Promise<void> {
  const pr = z
    .object({ state: z.string() })
    .parse(await github(`pulls/${requiredEnv("PR_NUMBER")}`));

  if (pr.state !== "open") {
    throw new Error("This preview's PR was closed");
  }
}

/** Stops the queued and building deployments this run started, or without a run, the PR's previews. */
export async function cancelBuilds({ runId }: { runId?: string } = {}): Promise<void> {
  async function cancelProject(project: Project): Promise<void> {
    const query = { limit: "100", projectId: project.id, state: "QUEUED,INITIALIZING,BUILDING" };

    async function cancelPage(until?: string): Promise<void> {
      const { deployments, pagination } = deploymentPageSchema.parse(
        await vercel({ path: "/v6/deployments", query: { ...query, ...(until ? { until } : {}) } }),
      );

      const obsolete = deployments.filter(
        (deployment) =>
          deployment.target !== "production" &&
          (runId
            ? deployment.meta?.ciRunId === runId
            : deployment.meta?.ciPreviewPr === requiredEnv("PR_NUMBER")),
      );

      await Promise.all(
        obsolete.map(async (deployment) => {
          try {
            await vercel({ method: "PATCH", path: `/v12/deployments/${deployment.uid}/cancel` });
          } catch (error) {
            const current = z
              .object({ readyState: z.string() })
              .parse(await vercel({ path: `/v13/deployments/${deployment.uid}` }));

            if (current.readyState !== "READY" && current.readyState !== "CANCELED") {
              throw error;
            }
          }

          process.stdout.write(`Stopped a ${project.app} build\n`);
        }),
      );

      if (pagination.next) {
        await cancelPage(String(pagination.next));
      }
    }

    await cancelPage();
  }

  await Promise.all(PROJECTS.map((project) => cancelProject(project)));
}

async function deployApp({
  project,
  target,
  adminAppUrl,
  apiUrl,
  cache,
  mainAppUrl,
  teamSlug,
}: {
  project: Project;
  target: Target;
  adminAppUrl: string;
  apiUrl: string;
  cache: CourseCacheAccess | null;
  mainAppUrl: string;
  teamSlug: string;
}): Promise<{ id: string; project: Project }> {
  if (target === "preview") {
    await assertPullRequestOpen();
  }

  const domain = target === "production" ? project.productionDomain : project.stagingDomain;

  const env = {
    DATABASE_URL: withVerifiedCertificate(requiredEnv("DATABASE_URL")),
    DATABASE_URL_UNPOOLED: requiredEnv("DATABASE_URL_UNPOOLED"),
    NEXT_PUBLIC_API_URL: target === "preview" && project.app === "api" ? "" : apiUrl,
    NEXT_PUBLIC_APP_DOMAIN: target === "preview" ? "" : domain,
    ...(project.app === "api" ? { ADMIN_APP_URL: adminAppUrl } : {}),
    ...(project.app === "main" ? {} : { MAIN_APP_URL: mainAppUrl }),
    ...(cache ? { APP_CACHE_SECRET: cache.secret } : {}),
    ...(cache?.bypass && project.app !== "main" ? { MAIN_CACHE_BYPASS_SECRET: cache.bypass } : {}),
  };

  const response = await vercel({
    body: {
      build: { env: { ...env, ...BUILD_ENV } },
      env,
      gitSource: {
        ref: requiredEnv("DEPLOY_REF"),
        repoId: requiredEnv("GITHUB_REPOSITORY_ID"),
        sha: requiredEnv("DEPLOY_SHA"),
        type: "github",
      },
      meta: {
        ciCommitSha: requiredEnv("DEPLOY_SHA"),
        ...(project.app === "api"
          ? { ciSandboxManifest: sandboxManifest(requiredEnv("DEPLOY_SHA")) }
          : {}),
        ciRunId: `${requiredEnv("GITHUB_RUN_ID")}-${requiredEnv("GITHUB_RUN_ATTEMPT")}`,
        ...(target === "preview" ? { ciPreviewPr: requiredEnv("PR_NUMBER") } : {}),
      },
      name: project.name,
      project: project.id,
      ...(target === "staging" ? { customEnvironmentSlugOrId: "staging" } : {}),
      // A production build stays off its domain until every app's build is ready (see `promote`).
      ...(target === "production" ? { autoAssignCustomDomains: false, target: "production" } : {}),
    },
    method: "POST",
    path: "/v13/deployments",
    query: { forceNew: "1", withCache: "1" },
  });

  const deployment = z.object({ id: z.string() }).parse(response);

  await waitForDeployment({
    app: project.app,
    id: deployment.id,
    onDomain: target === "staging",
    target,
  });

  if (target === "preview") {
    await vercel({
      body: { alias: getPreviewAlias({ app: project.app, teamSlug }) },
      method: "POST",
      path: `/v2/deployments/${deployment.id}/aliases`,
    });
  }

  return { id: deployment.id, project };
}

/** Waits for a build to be ready, and with `onDomain`, for Vercel to have moved its domain to it. */
export async function waitForDeployment({
  app,
  id,
  onDomain,
  target,
}: {
  app: string;
  id: string;
  onDomain: boolean;
  target: Target;
}): Promise<string> {
  async function checkDeployment(): Promise<string | undefined> {
    if (target === "preview") {
      await assertPullRequestOpen();
    }

    const current = deploymentSchema.parse(await vercel({ path: `/v13/deployments/${id}` }));

    if (
      current.readyState === "ERROR" ||
      current.readyState === "CANCELED" ||
      current.readyState === "BLOCKED" ||
      current.aliasError
    ) {
      throw new Error(`Vercel ${app} deployment failed: ${current.readyState}`);
    }

    if (current.readyState === "READY" && (!onDomain || current.aliasAssigned)) {
      return `https://${current.url}`;
    }

    return undefined;
  }

  // A short poll catches the last app going live sooner. A preview's poll also asks GitHub whether
  // its PR is open, so it keeps the default to stay inside the token's hourly quota.
  const url = await waitFor({
    check: checkDeployment,
    description: app,
    ...(target === "preview" ? {} : { intervalMs: 2000 }),
  });

  process.stdout.write(`${app}: ${url}\n`);

  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `- ${app}: ${url}\n`);
  }

  return url;
}

/**
 * Production builds don't take their domains, so a build that fails leaves every app on the last
 * release. Once all three are ready, they go live together and the release waits until each
 * domain serves its new build.
 */
async function promote(deployments: { id: string; project: Project }[]): Promise<void> {
  await Promise.all(
    deployments.map(({ id, project }) =>
      vercel({ method: "POST", path: `/v10/projects/${project.id}/promote/${id}` }),
    ),
  );

  await Promise.all(
    deployments.map(({ id, project }) =>
      waitFor({
        check: async () => {
          const served = z
            .object({ id: z.string() })
            .parse(await vercel({ path: `/v13/deployments/${project.productionDomain}` }));

          return served.id === id ? true : undefined;
        },
        description: `${project.productionDomain} to serve ${id}`,
        intervalMs: 1000,
      }),
    ),
  );

  process.stdout.write("Every production app now serves this release\n");
}

export async function deploy(target: Target): Promise<void> {
  const [teamSlug, cache] = await Promise.all([
    target === "preview" ? getTeamSlug() : "",
    target === "preview" ? getPreviewCacheAccess() : null,
  ]);

  const apiUrl = getAppUrl({ app: "api", target, teamSlug });
  const mainAppUrl = getAppUrl({ app: "main", target, teamSlug });
  const adminAppUrl = getAppUrl({ app: "admin", target, teamSlug });

  const results = await Promise.allSettled(
    PROJECTS.map((project) =>
      deployApp({ adminAppUrl, apiUrl, cache, mainAppUrl, project, target, teamSlug }),
    ),
  );

  const failures = results.filter((result) => result.status === "rejected");

  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((result) => {
        const error: unknown = result.reason;
        return error;
      }),
      `${failures.length} ${target} deployment(s) failed`,
    );
  }

  if (target === "production") {
    await promote(
      results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    );
  }
}
