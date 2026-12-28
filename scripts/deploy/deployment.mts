import { appendFile } from "node:fs/promises";
import { z } from "zod";
import { finishAll, getServedDeployment, getTeamSlug, github, vercel, waitFor } from "./api.mts";
import {
  type AppUrls,
  type PreviewAccess,
  type Project,
  type Target,
  getAppEnv,
  getPreviewAccess,
  getProject,
} from "./app-env.mts";
import { BUILD_ENV, PROJECTS, requiredEnv } from "./config.mts";
import { sandboxManifest } from "./sandbox-manifest.mts";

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
    return `https://${getPreviewAlias({ app, prNumber: requiredEnv("PR_NUMBER"), teamSlug })}`;
  }

  const project = getProject(app);
  return `https://${target === "production" ? project.productionDomain : project.stagingDomain}`;
}

function getPreviewAlias({
  app,
  prNumber,
  teamSlug,
}: {
  app: Project["app"];
  prNumber: string;
  teamSlug: string;
}): string {
  return `${getProject(app).name}-pr-${prNumber}-${teamSlug}.vercel.app`;
}

/** Deleting by hostname left every alias in place, so this deletes by ID and fails if Vercel refuses. */
async function removeAlias(hostname: string): Promise<void> {
  const alias = z
    .object({ uid: z.string() })
    .nullable()
    .parse(await vercel({ nullWhenMissing: true, path: `/v4/aliases/${hostname}` }));

  if (alias) {
    await vercel({ method: "DELETE", nullWhenMissing: false, path: `/v2/aliases/${alias.uid}` });
  }
}

/** Vercel never deletes a preview deployment that keeps a custom alias, so a closed PR drops its own. */
export async function removePreviewAliases(prNumber: string): Promise<void> {
  const teamSlug = await getTeamSlug();

  await Promise.all(
    PROJECTS.map((project) =>
      removeAlias(getPreviewAlias({ app: project.app, prNumber, teamSlug })),
    ),
  );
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

type LabVariant = { app: string; cache: boolean; env: Record<string, string>; label: string };

const NOTHING = { LAB_FS: "0", LAB_MODE: "full", VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD: "1" };
const both = (app: string): LabVariant[] => [
  { app, cache: true, env: { LAB_MODE: "today" }, label: "today" },
  { app, cache: false, env: NOTHING, label: "nothing" },
];

const LAB: LabVariant[] = [
  { app: "sites", cache: false, env: { LAB_FS: "0", LAB_MODE: "today" }, label: "core" },
  { app: "sites", cache: false, env: NOTHING, label: "nothing-1" },
  { app: "sites", cache: false, env: NOTHING, label: "nothing-2" },
  { app: "sites", cache: false, env: { ...NOTHING, LAB_TOP: '{"productionBrowserSourceMaps":true}' }, label: "nothing-release-maps" },
  { app: "sites", cache: false, env: { ...NOTHING, LAB_EXP: '{"turbopackSourceMaps":false}', LAB_TOP: '{"enablePrerenderSourceMaps":false}' }, label: "nothing-no-maps" },
  { app: "sites", cache: true, env: { LAB_MODE: "today" }, label: "today" },
  ...["main", "api", "admin", "brands"].flatMap(both),
  ...["main", "api"].map((app) => ({
    app,
    cache: false,
    env: { LAB_MODE: "today", LAB_TOP: '{"productionBrowserSourceMaps":true}' },
    label: "release-from-nothing",
  })),
];

async function deployApp({
  access,
  lab,
  project,
  target,
  urls,
}: {
  lab: LabVariant;
  access: PreviewAccess | null;
  project: Project;
  target: Target;
  teamSlug: string;
  urls: AppUrls;
}): Promise<{ id: string; project: Project }> {
  if (target === "preview") {
    await assertPullRequestOpen();
  }

  const env = getAppEnv({ access, project, target, urls });

  const response = await vercel({
    body: {
      build: { env: { ...env, ...BUILD_ENV, ...lab.env } },
      env,
      gitSource: {
        ref: requiredEnv("DEPLOY_REF"),
        repoId: requiredEnv("GITHUB_REPOSITORY_ID"),
        sha: requiredEnv("DEPLOY_SHA"),
        type: "github",
      },
      meta: {
        labVariant: lab.label,
        ciCommitSha: requiredEnv("DEPLOY_SHA"),
        ...(project.app === "api"
          ? { ciSandboxManifest: sandboxManifest(requiredEnv("DEPLOY_SHA")) }
          : {}),
        ciRunId: `${requiredEnv("GITHUB_RUN_ID")}-${requiredEnv("GITHUB_RUN_ATTEMPT")}`,
        ...(target === "preview" ? { ciPreviewPr: requiredEnv("PR_NUMBER") } : {}),
      },
      name: project.name,
      ...(lab.app === "sites" ? { buildMachine: "standard" } : {}),
      project: project.id,
      ...(target === "staging" ? { customEnvironmentSlugOrId: "staging" } : {}),
      // A production build stays off its domain until every app's build is ready (see `promote`).
      ...(target === "production" ? { autoAssignCustomDomains: false, target: "production" } : {}),
    },
    method: "POST",
    path: "/v13/deployments",
    query: { forceNew: "1", ...(lab.cache ? { withCache: "1" } : {}) },
  });

  const deployment = z.object({ id: z.string(), target: z.string().nullish() }).parse(response);

  // Vercel makes a project's first deployment its production one, whatever was asked for, and puts
  // it on the project's domains as soon as it's built.
  if (target !== "production" && deployment.target === "production") {
    await vercel({ method: "PATCH", path: `/v12/deployments/${deployment.id}/cancel` });

    throw new Error(
      `Vercel made this ${target} of ${project.app} a production deployment, so it was canceled before it could go live. A project's first deployment is always production: release ${project.app} once, then try again.`,
    );
  }

  await waitForDeployment({
    app: project.app,
    id: deployment.id,
    onDomain: target === "staging",
    target,
  });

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
}): Promise<void> {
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
}

/**
 * Production builds don't take their domains, so a build that fails leaves every app on the last
 * release. Once all are ready, they go live together and the release waits until each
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
            .nullable()
            .parse(await getServedDeployment(project.productionDomain));

          return served?.id === id ? true : undefined;
        },
        description: `${project.productionDomain} to serve ${id}`,
        intervalMs: 1000,
      }),
    ),
  );

  process.stdout.write("Every production app now serves this release\n");
}

export async function deploy(target: Target): Promise<void> {
  const [teamSlug, access] = await Promise.all([
    target === "preview" ? getTeamSlug() : "",
    target === "preview" ? getPreviewAccess() : null,
  ]);

  const urls = {
    adminAppUrl: getAppUrl({ app: "admin", target, teamSlug }),
    apiUrl: getAppUrl({ app: "api", target, teamSlug }),
    mainAppUrl: getAppUrl({ app: "main", target, teamSlug }),
    sitesAppUrl: getAppUrl({ app: "sites", target, teamSlug }),
  };

  const deployments = await finishAll({
    failure: `${target} deployment(s) failed`,
    tasks: LAB.map((lab) => deployApp({ access, lab, project: PROJECTS.find(({ app }) => app === lab.app) ?? PROJECTS[0], target, urls })),
  });

  if (target === "production") {
    await promote(deployments);
  }
}
