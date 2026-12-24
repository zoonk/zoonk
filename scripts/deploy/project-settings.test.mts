import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROJECTS } from "./config.mts";
import { checkProjectSettings } from "./project-settings.mts";

const EVERYTHING = [
  "APP_CACHE_SECRET",
  "APP_FOLLOW_UP_SECRET",
  "AZURE_SPEECH_KEY",
  "AZURE_SPEECH_REGION",
  "BETTER_AUTH_SECRET",
  "BLOB_STORE_ID",
  "BRAND_AI_PRICE",
  "BRAND_DOMAINS_TOKEN",
  "BRAND_PAGES_SECRET",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "MAILER_API_KEY",
  "NEXT_PUBLIC_SENTRY_DSN",
  "OPENAI_PRACTICE_API_KEY",
  "PRIVATE_BLOB_STORE_ID",
  "SENTRY_AUTH_TOKEN",
  "STRIPE_SECRET_KEY",
  "VERCEL_ORG_ID",
  "VERCEL_PROJECT_ID_SITES",
];

/** Half of the settings are the project's own and half the team's, on a second page. */
function serveSettings({ without = {} }: { without?: Record<string, string[]> } = {}) {
  const has = (projectId: string, names: string[]) =>
    names.filter((name) => !without[projectId]?.includes(name));

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init: RequestInit) => {
      expect(init.method).toBe("GET");

      const { pathname, searchParams } = url;
      const projectId = searchParams.get("projectId") ?? pathname.split("/")[3] ?? "";
      const project = PROJECTS.find(({ id }) => id === projectId);

      if (pathname === "/v1/env") {
        return Response.json(
          searchParams.has("until")
            ? {
                data: has(projectId, EVERYTHING.slice(8)).map((key, index) => ({
                  ...(index % 2 === 0
                    ? { applyToAllCustomEnvironments: true }
                    : { customEnvironmentIds: ["env_staging"] }),
                  key,
                  target: ["production"],
                  value: "secret-value",
                })),
                pagination: { next: null },
              }
            : { data: [], pagination: { next: 5 } },
        );
      }

      if (pathname.endsWith("/env")) {
        return Response.json({
          envs: has(projectId, EVERYTHING.slice(0, 8)).map((key) => ({
            customEnvironmentIds: ["env_staging"],
            key,
            target: ["production"],
            value: "secret-value",
          })),
        });
      }

      if (pathname.endsWith("/domains")) {
        return Response.json({
          domains: has(projectId, [
            project?.productionDomain ?? "",
            project?.stagingDomain ?? "",
          ]).map((name) => ({ name })),
        });
      }

      return Response.json({ customEnvironments: [{ id: "env_staging", slug: "staging" }] });
    }),
  );
}

describe(checkProjectSettings, () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ORG_ID", "test-team");
    vi.stubEnv("VERCEL_TOKEN", "test-token");
    vi.stubEnv("VERCEL_PROJECT_ID_API", "api-project");
    vi.stubEnv("VERCEL_PROJECT_ID_MAIN", "main-project");
    vi.stubEnv("VERCEL_PROJECT_ID_ADMIN", "admin-project");
    vi.stubEnv("VERCEL_PROJECT_ID_BRANDS", "brands-project");
    vi.stubEnv("VERCEL_PROJECT_ID_SITES", "sites-project");
    vi.stubEnv("VERCEL_PROJECT_ID_TEAMS", "teams-project");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["production", "staging"] as const)(
    "lets %s go on when nothing is missing",
    async (target) => {
      serveSettings();

      await expect(checkProjectSettings(target)).resolves.toBeUndefined();
    },
  );

  it("stops a release with the names each project lacks, and no value", async () => {
    serveSettings({
      without: {
        "brands-project": ["BRAND_PAGES_SECRET"],
        "sites-project": [
          "BLOB_STORE_ID",
          "BETTER_AUTH_SECRET",
          "STRIPE_SECRET_KEY",
          "sites.zoonk.app",
        ],
        "teams-project": ["BRAND_AI_PRICE"],
      },
    });

    await expect(checkProjectSettings("production")).rejects.toThrow(
      [
        "Nothing was deployed: these Vercel projects lack what production needs.",
        "zoonk-brands: BRAND_PAGES_SECRET",
        "zoonk-sites: the domain sites.zoonk.app, BETTER_AUTH_SECRET, BLOB_STORE_ID",
        "zoonk-teams: BRAND_AI_PRICE",
      ].join("\n"),
    );
  });
});
