import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { PROJECTS } from "./config.mts";
import { cancelBuilds, deploy } from "./deployment.mts";
import { sandboxManifest } from "./sandbox-manifest.mts";
import { stubVercelEnvironment } from "./stub-vercel-environment.mts";

type Call = { url: URL; body: Record<string, unknown>; method: string };

const EVERY_APP = PROJECTS.map(({ app }) => app).join(", ");

beforeEach(() => {
  stubVercelEnvironment();
  vi.stubEnv("GH_TOKEN", "test-github-token");
  vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
  vi.stubEnv("GITHUB_REPOSITORY_ID", "924786497");
  vi.stubEnv("GITHUB_RUN_ID", "100");
  vi.stubEnv("GITHUB_RUN_ATTEMPT", "1");
  vi.stubEnv("DEPLOY_SHA", "tested-sha");
  vi.stubEnv("DEPLOY_REF", "main");
  vi.stubEnv("PR_NUMBER", "42");
  vi.stubEnv("DATABASE_URL", "postgresql://pr-database?sslmode=require&channel_binding=require");
  vi.stubEnv("DATABASE_URL_UNPOOLED", "postgresql://pr-database-direct?sslmode=require");
  vi.stubEnv("GITHUB_STEP_SUMMARY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function intercept(handler: (call: Call) => unknown): undefined {
  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => {
    const value = handler({
      body: z
        .record(z.string(), z.unknown())
        .parse(JSON.parse(typeof init.body === "string" ? init.body : "{}")),
      method: init.method ?? "GET",
      url,
    });

    return Promise.resolve(value).then((body) =>
      body === null ? new Response(null, { status: 404 }) : Response.json(body),
    );
  });
}

/**
 * Vercel's answers for staging and production: a build is ready on its domain, a promotion is
 * accepted, and each production domain serves the build the test named after its project.
 */
function productionResponse(call: Call) {
  if (call.url.pathname.startsWith("/v10/projects/")) {
    return {};
  }

  const domain = PROJECTS.find((project) => call.url.pathname.endsWith(project.productionDomain));

  if (domain) {
    return { id: domain.id };
  }

  return { aliasAssigned: true, readyState: "READY", url: "production.vercel.app" };
}

describe(deploy, () => {
  it("starts every production build before waiting for any one build to succeed", async () => {
    const submissions: Call[] = [];
    const barrier = Promise.withResolvers<boolean>();

    intercept(async (call) => {
      if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
        submissions.push(call);

        if (submissions.length === PROJECTS.length) {
          barrier.resolve(true);
        }

        await barrier.promise;
        return { id: String(call.body.project) };
      }

      return productionResponse(call);
    });

    await deploy("production");

    expect(submissions).toHaveLength(PROJECTS.length);

    expect(submissions.map((call) => call.body.project)).toStrictEqual(
      PROJECTS.map((project) => project.id),
    );

    expect(submissions.find((call) => call.body.project === "api-project")?.body).toMatchObject({
      meta: { ciCommitSha: "tested-sha", ciSandboxManifest: sandboxManifest("tested-sha") },
    });

    for (const call of submissions) {
      expect(call.body).toMatchObject({
        gitSource: { ref: "main", sha: "tested-sha" },
        target: "production",
      });

      expect(call.url.searchParams.has("withCache")).toBe(false);
      expect(call.body.build).toMatchObject({ env: { VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD: "1" } });

      expect(call.body).toHaveProperty("autoAssignCustomDomains", false);
      expect(call.body).not.toHaveProperty("buildMachine");
      expect(call.body).not.toHaveProperty("customEnvironmentSlugOrId");
    }
  });

  it("puts every production app live together, once all builds are ready", async () => {
    const events: string[] = [];
    const ready = new Set<string>();

    intercept((call) => {
      if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
        return { id: String(call.body.project) };
      }

      if (call.url.pathname.startsWith("/v10/projects/")) {
        events.push(`promote ${call.url.pathname.split("/").at(-1) ?? ""}`);
        return {};
      }

      const id = call.url.pathname.split("/").at(-1) ?? "";

      if (!id.includes(".")) {
        ready.add(id);
        events.push(`ready ${id}`);
      }

      return productionResponse(call);
    });

    await deploy("production");

    const firstPromotion = events.findIndex((event) => event.startsWith("promote"));

    const readyBeforePromotion = events
      .slice(0, firstPromotion)
      .filter((event) => event.startsWith("ready"));

    expect(ready.size).toBe(PROJECTS.length);
    expect(readyBeforePromotion).toHaveLength(PROJECTS.length);

    expect(events.filter((event) => event.startsWith("promote")).toSorted()).toStrictEqual(
      PROJECTS.map((project) => `promote ${project.id}`).toSorted(),
    );
  });

  it("waits for a new app's domain, which serves nothing before its first release", async () => {
    let asked = 0;

    intercept((call) => {
      if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
        return { id: String(call.body.project) };
      }

      if (call.url.pathname.endsWith("/sites.zoonk.app")) {
        asked += 1;
        return asked === 1 ? null : { id: "sites-project" };
      }

      return productionResponse(call);
    });

    await deploy("production");

    expect(asked).toBe(2);
  });

  it("builds only the apps a preview was asked for, and names no address for the others", async () => {
    vi.stubEnv("PREVIEW_APPS", "main, people");
    const submissions = new Map<unknown, Call>();

    intercept((call) => {
      if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
        submissions.set(call.body.project, call);
        return { id: String(call.body.project) };
      }

      return {
        deployments: [],
        readyState: "READY",
        slug: "zoonk",
        state: "open",
        url: "preview.vercel.app",
      };
    });

    await deploy("preview");

    expect(new Set(submissions.keys())).toStrictEqual(
      new Set(["api-project", "main-project", "people-project"]),
    );

    const env = submissions.get("api-project")?.body.env;

    expect(env).toHaveProperty("PEOPLE_APP_URL", "https://zoonk-people-pr-42-zoonk.vercel.app");
    expect(env).not.toHaveProperty("ADMIN_APP_URL");
    expect(env).not.toHaveProperty("SITES_APP_URL");
  });

  it("starts every preview build at once, pointing each app at the others' PR addresses", async () => {
    vi.stubEnv("PREVIEW_APPS", EVERY_APP);
    vi.stubEnv("DEPLOY_REF", `cw/${"a-branch-name-long-enough-for-vercel-to-shorten-".repeat(2)}`);
    const submissions: Call[] = [];
    const aliases: Call[] = [];
    const barrier = Promise.withResolvers<boolean>();

    intercept(async (call) => {
      if (call.url.hostname === "api.github.com") {
        return { state: "open" };
      }

      if (call.url.pathname === "/v2/teams/test-team") {
        return { slug: "zoonk" };
      }

      if (call.url.pathname.endsWith("/aliases")) {
        aliases.push(call);
        return {};
      }

      if (call.url.pathname === "/v6/deployments") {
        const project = call.url.searchParams.get("projectId");

        if (project === "admin-project") {
          return { deployments: [] };
        }

        return { deployments: [{ state: project === "main-project" ? "ERROR" : "READY" }] };
      }

      if (call.method === "POST") {
        submissions.push(call);

        if (submissions.length === PROJECTS.length) {
          barrier.resolve(true);
        }

        await barrier.promise;
        return { id: `dpl-${String(call.body.project)}` };
      }

      return { readyState: "READY", url: "preview.vercel.app" };
    });

    await deploy("preview");

    expect(submissions).toHaveLength(PROJECTS.length);

    const withDatabase = submissions.filter((call) => call.body.project !== "brands-project");

    for (const call of withDatabase) {
      expect(call.body.env).toMatchObject({
        DATABASE_URL: "postgresql://pr-database?sslmode=verify-full&channel_binding=require",
        DATABASE_URL_UNPOOLED: "postgresql://pr-database-direct?sslmode=require",
      });

      expect(call.body.build).toMatchObject({ env: call.body.env });
      expect(call.body.build).toMatchObject({ env: { PNPM_CONFIG_RUNTIME: "false" } });

      expect(call.body).not.toHaveProperty("buildMachine");
    }

    const continuing = PROJECTS.filter((project) =>
      submissions.some(
        (call) =>
          call.body.project === project.id && call.url.searchParams.get("withCache") === "1",
      ),
    );

    expect(continuing.map(({ app }) => app)).toStrictEqual(["api"]);

    const [api, main, admin] = PROJECTS.map((project) =>
      submissions.find((call) => call.body.project === project.id),
    );

    expect(api?.body.env).toMatchObject({
      ADMIN_APP_URL: "https://zoonk-admin-pr-42-zoonk.vercel.app",
      MAIN_APP_URL: "https://zoonk-pr-42-zoonk.vercel.app",
      NEXT_PUBLIC_API_URL: "",
    });

    expect(admin?.body.env).toHaveProperty("MAIN_APP_URL", "https://zoonk-pr-42-zoonk.vercel.app");
    expect(main?.body.env).not.toHaveProperty("MAIN_APP_URL");

    for (const call of [main, admin]) {
      expect(call?.body.env).toHaveProperty(
        "NEXT_PUBLIC_API_URL",
        "https://zoonk-api-pr-42-zoonk.vercel.app",
      );

      expect(call?.body.env).not.toHaveProperty("ADMIN_APP_URL");
    }

    expect(
      Object.fromEntries(aliases.map((call) => [call.url.pathname, call.body.alias])),
    ).toStrictEqual({
      "/v2/deployments/dpl-admin-project/aliases": "zoonk-admin-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-api-project/aliases": "zoonk-api-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-brands-project/aliases": "zoonk-brands-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-main-project/aliases": "zoonk-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-people-project/aliases": "zoonk-people-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-schools-project/aliases": "zoonk-schools-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-sites-project/aliases": "zoonk-sites-pr-42-zoonk.vercel.app",
      "/v2/deployments/dpl-teams-project/aliases": "zoonk-teams-pr-42-zoonk.vercel.app",
    });
  });

  it("cancels a preview that Vercel made production, before it can go live", async () => {
    vi.stubEnv("PREVIEW_APPS", "brands");
    const canceled: string[] = [];

    intercept((call) => {
      const { pathname } = call.url;

      if (call.method === "POST" && pathname === "/v13/deployments") {
        const id = String(call.body.project);
        return { id, target: id === "brands-project" ? "production" : null };
      }

      if (call.method === "PATCH" && pathname.endsWith("/cancel")) {
        canceled.push(pathname);
        return {};
      }

      if (pathname.startsWith("/v2/teams/")) {
        return { slug: "zoonk" };
      }

      if (pathname.startsWith("/repos/")) {
        return { state: "open" };
      }

      return {
        aliasAssigned: true,
        deployments: [],
        readyState: "READY",
        url: "preview.vercel.app",
      };
    });

    await expect(deploy("preview")).rejects.toThrow("1 preview deployment(s) failed");
    expect(canceled).toStrictEqual(["/v12/deployments/brands-project/cancel"]);
  });

  it("deploys no preview when the team's address suffix can't be read", async () => {
    const submissions: Call[] = [];

    intercept((call) => {
      if (call.url.pathname === "/v2/teams/test-team") {
        throw new Error("Vercel is down");
      }

      if (call.method === "POST") {
        submissions.push(call);
      }

      return { id: "deployment", readyState: "READY", url: "preview.vercel.app" };
    });

    await expect(deploy("preview")).rejects.toThrow("Vercel is down");
    expect(submissions).toHaveLength(0);
  });

  it.each([
    { adminUrl: "https://admin.zoonk.com", target: "production", url: "https://www.zoonk.com" },
    { adminUrl: "https://admin.zoonk.dev", target: "staging", url: "https://main.zoonk.dev" },
  ] as const)(
    "points the $target API at the $target main and admin apps",
    async ({ adminUrl, target, url }) => {
      const submissions: Call[] = [];

      intercept((call) => {
        if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
          submissions.push(call);
          return { id: String(call.body.project) };
        }

        return productionResponse(call);
      });

      await deploy(target);

      const [api, main, admin] = submissions;

      expect(api?.body.env).toHaveProperty("MAIN_APP_URL", url);
      expect(api?.body.env).toHaveProperty("ADMIN_APP_URL", adminUrl);
      expect(admin?.body.env).toHaveProperty("MAIN_APP_URL", url);
      expect(main?.body.env).not.toHaveProperty("MAIN_APP_URL");

      for (const call of [main, admin]) {
        expect(call?.body.env).not.toHaveProperty("ADMIN_APP_URL");
      }
    },
  );

  it.each(["ERROR", "BLOCKED", "CANCELED"])(
    "reports a %s production app after the remaining builds have completed",
    async (state) => {
      const completed: string[] = [];

      const promoted: string[] = [];

      intercept((call) => {
        if (call.url.pathname.startsWith("/v10/projects/")) {
          promoted.push(call.url.pathname);
          return {};
        }

        if (call.method === "POST") {
          return { id: String(call.body.project) };
        }

        const id = call.url.pathname.split("/").at(-1) ?? "";
        completed.push(id);

        return {
          aliasAssigned: true,
          readyState: id === PROJECTS[0].id ? state : "READY",
          url: `${id}.vercel.app`,
        };
      });

      await expect(deploy("production")).rejects.toThrow("1 production deployment(s) failed");
      expect(completed).toHaveLength(PROJECTS.length);
      expect(promoted).toHaveLength(0);
    },
  );
});

describe("preview course cache access", () => {
  it("gives a preview's apps one cache secret for every redeploy, and its API main's bypass", async () => {
    vi.stubEnv("PREVIEW_APPS", `${EVERY_APP}, blog`);
    vi.stubEnv("NEWSLETTER_SIGNUP_SECRET", "run-secret");
    const submissions = new Map<string, Call>();

    intercept((call) => {
      if (call.url.hostname === "api.github.com") {
        return { state: "open" };
      }

      if (call.url.pathname === "/v2/teams/test-team") {
        return { slug: "zoonk" };
      }

      if (call.url.pathname === "/v9/projects/main-project") {
        return {
          protectionBypass: {
            "main-automation-bypass": { scope: "automation-bypass" },
            "main-share-link": { scope: "shareable-link" },
          },
        };
      }

      if (call.method === "POST") {
        submissions.set(String(call.body.project), call);
        return { id: String(call.body.project) };
      }

      return { deployments: [], readyState: "READY", url: "preview.vercel.app" };
    });

    await deploy("preview");

    const [api, main, admin, brands, sites, schools, people] = PROJECTS.map(
      (project) => submissions.get(project.id)?.body.env,
    );

    const secret = z.object({ APP_CACHE_SECRET: z.string().regex(/^[a-f0-9]{64}$/u) }).parse(api);

    expect(api).toHaveProperty("NEWSLETTER_SIGNUP_SECRET", "run-secret");
    expect(main).not.toHaveProperty("NEWSLETTER_SIGNUP_SECRET");
    expect(main).toHaveProperty("NEXT_PUBLIC_APP_DOMAIN", "zoonk-pr-42-zoonk.vercel.app");
    expect(api).toHaveProperty("NEXT_PUBLIC_APP_DOMAIN", "zoonk-api-pr-42-zoonk.vercel.app");

    expect(sites).toMatchObject({
      NEXT_PUBLIC_APP_DOMAIN: "",
      SCHOOLS_APP_URL: "https://zoonk-schools-pr-42-zoonk.vercel.app",
      SITES_APP_URL: "https://zoonk-sites-pr-42-zoonk.vercel.app",
      TEAMS_APP_URL: "https://zoonk-teams-pr-42-zoonk.vercel.app",
    });

    expect(admin).not.toHaveProperty("NEWSLETTER_SIGNUP_SECRET");
    expect(api).toHaveProperty("MAIN_CACHE_BYPASS_SECRET", "main-automation-bypass");
    expect(admin).toHaveProperty("MAIN_CACHE_BYPASS_SECRET", "main-automation-bypass");
    expect(main).not.toHaveProperty("MAIN_CACHE_BYPASS_SECRET");
    expect(api).toHaveProperty("SITES_APP_URL", "https://zoonk-sites-pr-42-zoonk.vercel.app");
    expect(sites).toHaveProperty("APP_CACHE_SECRET", secret.APP_CACHE_SECRET);
    expect(main).toHaveProperty("APP_CACHE_SECRET", secret.APP_CACHE_SECRET);
    expect(admin).toHaveProperty("APP_CACHE_SECRET", secret.APP_CACHE_SECRET);

    const shared = z.object({ BRAND_PAGES_SECRET: z.string().regex(/^[a-f0-9]{64}$/u) }).parse(api);

    expect(shared.BRAND_PAGES_SECRET).not.toBe(secret.APP_CACHE_SECRET);
    expect(main).not.toHaveProperty("BRAND_PAGES_SECRET");

    const signedIn = z
      .object({
        APP_FOLLOW_UP_SECRET: z.string().regex(/^[a-f0-9]{64}$/u),
        BETTER_AUTH_SECRET: z.string().regex(/^[a-f0-9]{64}$/u),
      })
      .parse(sites);

    for (const env of [api, main, admin, sites, schools]) {
      expect(env).toMatchObject(signedIn);
    }

    // Nobody signs in there, so nothing it gets could open an account.
    expect(people).toMatchObject({ APP_CACHE_SECRET: secret.APP_CACHE_SECRET });
    expect(people).not.toHaveProperty("BETTER_AUTH_SECRET");
    expect(people).not.toHaveProperty("APP_FOLLOW_UP_SECRET");

    expect(brands).toStrictEqual({
      BRAND_PAGES_SECRET: shared.BRAND_PAGES_SECRET,
      NEXT_PUBLIC_API_URL: "https://zoonk-api-pr-42-zoonk.vercel.app",
      NEXT_PUBLIC_APP_DOMAIN: "",
    });

    await deploy("preview");

    expect(submissions.get(PROJECTS[0].id)?.body.env).toStrictEqual(api);
  });

  it.each(["production"] as const)(
    "keeps the %s projects' own cache secrets, which outlast one app's redeploy",
    async (target) => {
      const submissions: Call[] = [];

      intercept((call) => {
        if (call.method === "POST" && call.url.pathname === "/v13/deployments") {
          submissions.push(call);
          return { id: String(call.body.project) };
        }

        return productionResponse(call);
      });

      await deploy(target);

      expect(submissions).toHaveLength(PROJECTS.length);

      for (const call of submissions) {
        expect(call.body.env).not.toHaveProperty("APP_CACHE_SECRET");
        expect(call.body.env).not.toHaveProperty("APP_FOLLOW_UP_SECRET");
        expect(call.body.env).not.toHaveProperty("BETTER_AUTH_SECRET");
      }
    },
  );
});

describe(cancelBuilds, () => {
  it("cancels only this run's builds, including later result pages, with or without a PR", async () => {
    vi.stubEnv("PR_NUMBER", "");
    const canceled: string[] = [];

    intercept((call) => {
      if (call.method === "PATCH") {
        canceled.push(call.url.pathname);
        return {};
      }

      if (call.url.searchParams.has("until")) {
        return {
          deployments: [{ meta: { ciRunId: "100-1" }, uid: "old-page-2" }],
          pagination: { next: null },
        };
      }

      return {
        deployments: [
          { meta: { ciRunId: "100-1" }, uid: "old" },
          { meta: { ciPreviewPr: "42", ciRunId: "100-1" }, uid: "old-preview" },
          { meta: { ciRunId: "101-1" }, uid: "new" },
          { meta: { ciRunId: "100-1" }, target: "production", uid: "prod" },
        ],
        pagination: { next: 123 },
      };
    });

    await cancelBuilds({ runId: "100-1" });

    expect(canceled).toHaveLength(PROJECTS.length * 3);
    expect(canceled.every((path) => /\/old(?:-preview|-page-2)?\/cancel$/u.test(path))).toBe(true);
  });
});
