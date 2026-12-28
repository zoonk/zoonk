import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MS_PER_DAY } from "../../packages/utils/src/date.ts";

type Branch = {
  base?: boolean;
  name: string;
  pr?: boolean;
  pushed?: number;
  ran?: number[];
  unlisted?: boolean;
};

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY).toISOString();

const deletionSchema = z.object({
  variables: z.object({
    input: z.object({
      refUpdates: z.tuple([z.object({ beforeOid: z.string(), name: z.string() })]),
    }),
  }),
});

function readDeletion(body: unknown): string {
  const { variables } = deletionSchema.parse(JSON.parse(String(body)));
  const [{ beforeOid, name }] = variables.input.refUpdates;
  return `${name}@${beforeOid}`;
}

function stubGitHub(branches: Branch[], { moved = [] }: { moved?: string[] } = {}) {
  const deletions: string[] = [];
  const find = (name: string | null) => branches.find((branch) => branch.name === name);

  function answer(url: URL, init: RequestInit): unknown {
    const query = url.searchParams;

    if (url.pathname === "/graphql") {
      const deletion = readDeletion(init.body);

      if (moved.some((name) => deletion.startsWith(`refs/heads/${name}@`))) {
        return { data: { updateRefs: null }, errors: [{ message: "the branch moved" }] };
      }

      deletions.push(deletion);
      return { data: { updateRefs: {} } };
    }

    if (url.pathname.endsWith("/git/matching-refs/heads/")) {
      return branches.map(({ name }) => ({
        object: { sha: `sha-of-${name}` },
        ref: `refs/heads/${name}`,
      }));
    }

    if (url.pathname.endsWith("/activity")) {
      const branch = find(query.get("ref"));
      const after = branch?.unlisted ? "sha-before-the-push" : `sha-of-${branch?.name}`;
      return branch?.pushed === undefined ? [] : [{ after, timestamp: daysAgo(branch.pushed) }];
    }

    if (url.pathname.endsWith("/actions/runs")) {
      const ran = find(query.get("branch"))?.ran ?? [];
      return { workflow_runs: ran.map((days) => ({ run_started_at: daysAgo(days) })) };
    }

    if (url.pathname.endsWith("/pulls")) {
      const head = find(query.get("head")?.replace("zoonk:", "") ?? null);
      return head?.pr || find(query.get("base"))?.base ? [{}] : [];
    }

    return { node_id: "repository" };
  }

  vi.stubGlobal("fetch", (url: URL, init: RequestInit) =>
    Promise.resolve(Response.json(answer(url, init))),
  );

  return deletions;
}

describe("Unused branch cleanup", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("GITHUB_REPOSITORY", "zoonk/zoonk");
    vi.stubEnv("GH_TOKEN", "test-github-token");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("deletes only the branches nobody is using", async () => {
    const deletions = stubGitHub([
      { name: "main", pushed: 9 },
      { name: "keep/pictures", pushed: 9 },
      { name: "cw/left-behind", pushed: 3, ran: [3] },
      { name: "cw/never-ran", pushed: 3 },
      { name: "cw/pushed-today", pushed: 0 },
      { name: "cw/ran-today", pushed: 9, ran: [0] },
      { name: "cw/open-pr", pr: true, pushed: 9 },
      { base: true, name: "cw/bottom-of-a-stack", pushed: 9 },
      { name: "cw/just-made" },
      { name: "cw/push-not-listed-yet", pushed: 9, unlisted: true },
      { name: "cw/old-run-rerun-today", pushed: 9, ran: [8, 0] },
    ]);

    await import("./unused-branches.mts");

    expect(deletions.toSorted()).toStrictEqual([
      "refs/heads/cw/left-behind@sha-of-cw/left-behind",
      "refs/heads/cw/never-ran@sha-of-cw/never-ran",
    ]);
  });

  it("deletes the rest and fails when GitHub refuses one, such as a branch pushed to meanwhile", async () => {
    const deletions = stubGitHub(
      [
        { name: "cw/moved", pushed: 3 },
        { name: "cw/left-behind", pushed: 3 },
      ],
      { moved: ["cw/moved"] },
    );

    await expect(import("./unused-branches.mts")).rejects.toThrow(
      "1 branch(es) couldn't be checked or deleted",
    );

    expect(deletions).toStrictEqual(["refs/heads/cw/left-behind@sha-of-cw/left-behind"]);
  });
});
