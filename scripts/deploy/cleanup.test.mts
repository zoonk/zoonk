import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubVercelEnvironment } from "./stub-vercel-environment.mts";

function stubServices({
  deletionStatus,
  secondState,
}: {
  deletionStatus: (url: URL) => number;
  secondState: string;
}) {
  const deletions: string[] = [];
  const prReads: URL[] = [];

  function answer(url: URL, init: RequestInit) {
    if (url.hostname === "api.github.com") {
      prReads.push(url);
      return Response.json({ state: prReads.length === 1 ? "closed" : secondState });
    }

    if (init.method === "DELETE") {
      deletions.push(`${url.hostname}${url.pathname}`);
      return Response.json({}, { status: deletionStatus(url) });
    }

    if (url.pathname === "/v2/teams/test-team") {
      return Response.json({ slug: "zoonk" });
    }

    if (url.pathname.startsWith("/v4/aliases/")) {
      const hostname = url.pathname.replace("/v4/aliases/", "");
      const missing = hostname.startsWith("zoonk-admin-");

      return Response.json(missing ? {} : { uid: `id-of-${hostname}` }, {
        status: missing ? 404 : 200,
      });
    }

    if (url.hostname === "api.vercel.com") {
      return Response.json({ deployments: [], pagination: { next: null } });
    }

    return Response.json({ branches: [{ id: "br-preview", name: "preview/pr-42" }] });
  }

  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => Promise.resolve(answer(url, init)));
  return { deletions, prReads };
}

describe("Closed PR cleanup", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("PR_NUMBER", "42");
    vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
    vi.stubEnv("GH_TOKEN", "test-github-token");
    stubVercelEnvironment();
    vi.stubEnv("NEON_API_KEY", "test-neon-key");
    vi.stubEnv("NEON_PROJECT_ID", "test-project");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(["closed", "open"])(
    "rechecks PR state before removing its database branch and addresses: %s",
    async (state) => {
      const { deletions, prReads } = stubServices({
        deletionStatus: () => 200,
        secondState: state,
      });

      await import("./cleanup.mts");

      expect(prReads).toHaveLength(2);

      expect(deletions.toSorted()).toStrictEqual(
        state === "closed"
          ? [
              "api.vercel.com/v2/aliases/id-of-zoonk-api-pr-42-zoonk.vercel.app",
              "api.vercel.com/v2/aliases/id-of-zoonk-brands-pr-42-zoonk.vercel.app",
              "api.vercel.com/v2/aliases/id-of-zoonk-pr-42-zoonk.vercel.app",
              "api.vercel.com/v2/aliases/id-of-zoonk-sites-pr-42-zoonk.vercel.app",
              "api.vercel.com/v2/aliases/id-of-zoonk-teams-pr-42-zoonk.vercel.app",
              "console.neon.tech/api/v2/projects/test-project/branches/br-preview",
            ]
          : [],
      );
    },
  );

  it.each([403, 404])(
    "fails after deleting the database branch when Vercel keeps an address: %s",
    async (status) => {
      const { deletions } = stubServices({
        deletionStatus: (url) => (url.hostname === "api.vercel.com" ? status : 200),
        secondState: "closed",
      });

      await expect(import("./cleanup.mts")).rejects.toThrow(`HTTP ${status}`);

      expect(deletions).toContain(
        "console.neon.tech/api/v2/projects/test-project/branches/br-preview",
      );
    },
  );
});
