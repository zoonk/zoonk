import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubVercelEnvironment } from "./stub-vercel-environment.mts";

const NEON_BRANCHES = "console.neon.tech/api/v2/projects/test-project/branches";

function stubServices({ deletionStatus = () => 200 }: { deletionStatus?: (url: URL) => number }) {
  const deletions: string[] = [];

  function answer(url: URL, init: RequestInit) {
    if (url.hostname === "api.github.com") {
      return Response.json({ state: url.pathname.endsWith("/43") ? "open" : "closed" });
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

    return Response.json({
      branches: [
        { id: "br-closed", name: "preview/pr-42" },
        { id: "br-open", name: "preview/pr-43" },
        { id: "br-closed-too", name: "preview/pr-44" },
        { id: "br-by-hand", name: "preview/pr-42-copy" },
        { id: "br-staging", name: "staging" },
      ],
    });
  }

  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => Promise.resolve(answer(url, init)));
  return deletions;
}

function previewOf(pr: number, branchId: string) {
  return [
    `api.vercel.com/v2/aliases/id-of-zoonk-api-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-brands-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-people-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-schools-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-sites-pr-${pr}-zoonk.vercel.app`,
    `api.vercel.com/v2/aliases/id-of-zoonk-teams-pr-${pr}-zoonk.vercel.app`,
    `${NEON_BRANCHES}/${branchId}`,
  ];
}

describe("Closed PR cleanup", () => {
  beforeEach(() => {
    vi.resetModules();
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

  it("removes the previews of closed PRs and no other database branch", async () => {
    const deletions = stubServices({});

    await import("./cleanup.mts");

    expect(deletions.toSorted()).toStrictEqual(
      [...previewOf(42, "br-closed"), ...previewOf(44, "br-closed-too")].toSorted(),
    );
  });

  it.each([403, 404])(
    "keeps the branch for the next run when Vercel keeps an address, and removes the rest: %s",
    async (status) => {
      const deletions = stubServices({
        deletionStatus: (url) => (url.pathname.includes("-pr-42-") ? status : 200),
      });

      await expect(import("./cleanup.mts")).rejects.toThrow("1 preview(s) couldn't be removed");

      expect(deletions).not.toContain(`${NEON_BRANCHES}/br-closed`);
      expect(deletions).toContain(`${NEON_BRANCHES}/br-closed-too`);
    },
  );
});
