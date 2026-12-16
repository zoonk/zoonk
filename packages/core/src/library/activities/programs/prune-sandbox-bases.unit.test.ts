import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import {
  type PruneFacts,
  type Removal,
  type SandboxRecord,
  pruneSandboxBases,
} from "./prune-sandbox-bases";

const NOW = 100 * MS_PER_DAY;
const GIB = 1024 ** 3;

function deployment({ commit, day, ref }: { commit: string; day: number; ref: string }) {
  return { commit, createdAt: day * MS_PER_DAY, promoted: true, ref };
}

const production = deployment({ commit: "prod", day: 90, ref: "v2.10.0" });

function factsWith(overrides: Partial<PruneFacts> = {}): PruneFacts {
  return {
    mainCommits: ["main"],
    production,
    productionHistory: [
      production,
      deployment({ commit: "r3", day: 89, ref: "v2.9.3" }),
      deployment({ commit: "r3", day: 88, ref: "v2.9.3" }),
      deployment({ commit: "r2", day: 87, ref: "v2.9.2" }),
      deployment({ commit: "r1", day: 86, ref: "v2.9.1" }),
      deployment({ commit: "r0", day: 85, ref: "v2.9.0" }),
    ],
    pullRequests: [],
    releaseTags: [
      { commit: "r0", tag: "v2.9.0" },
      { commit: "prod", tag: "v2.10.0" },
    ],
    staging: "main",
    ...overrides,
  };
}

/** A base's name ends in the commit it was built for, as a recipe change would rename it. */
function base(commit: string, overrides: Partial<SandboxRecord> = {}): SandboxRecord {
  const name = `code-python-${commit}`;

  return {
    createdAt: 50 * MS_PER_DAY,
    name,
    snapshots: [{ id: `snap-${name}`, sizeBytes: GIB }],
    status: "stopped",
    ...overrides,
  };
}

async function prune({
  dryRun = false,
  facts = factsWith(),
  namesAt = (commit) => Promise.resolve([`code-python-${commit}`]),
  readFacts = () => Promise.resolve(facts),
  sandboxes,
}: {
  dryRun?: boolean;
  facts?: PruneFacts;
  namesAt?: (commit: string) => Promise<string[]>;
  readFacts?: () => Promise<PruneFacts>;
  sandboxes: SandboxRecord[];
}) {
  const removed: Removal[] = [];

  const plan = await pruneSandboxBases({
    dryRun,
    namesAt,
    now: NOW,
    readFacts,
    readSandboxes: () => Promise.resolve({ sandboxes, strays: [] }),
    remove: (removal) => {
      removed.push(removal);
      return Promise.resolve();
    },
    write: () => {},
  });

  return { plan, removed: removed.map((removal) => removal.name) };
}

describe(pruneSandboxBases, () => {
  it("keeps the bases production, the three releases before it and main fork, and removes the rest", async () => {
    const { removed } = await prune({
      sandboxes: ["prod", "r3", "r2", "r1", "r0", "main", "superseded"].map((commit) =>
        base(commit),
      ),
    });

    expect(removed.toSorted()).toStrictEqual(["code-python-r0", "code-python-superseded"]);
  });

  it("counts only builds that served production toward the three releases before it", async () => {
    const older = factsWith().productionHistory.slice(1);

    const staged = [89.3, 89.4, 89.5].map((day) => ({
      ...deployment({ commit: `staged-${day}`, day, ref: "v2.10.0" }),
      promoted: false,
    }));

    const { removed } = await prune({
      facts: factsWith({ productionHistory: [production, ...staged, ...older] }),
      sandboxes: [
        "prod",
        "r3",
        "r2",
        "r1",
        "r0",
        "main",
        ...staged.map(({ commit }) => commit),
      ].map((commit) => base(commit)),
    });

    expect(removed.toSorted()).toStrictEqual([
      "code-python-r0",
      ...staged.map(({ commit }) => `code-python-${commit}`),
    ]);
  });

  it("keeps a base any main commit since production names, since any of them can be released", async () => {
    const { removed } = await prune({
      facts: factsWith({ mainCommits: ["main", "earlier"] }),
      sandboxes: [base("prod"), base("main"), base("earlier")],
    });

    expect(removed).toStrictEqual([]);
  });

  it("keeps what a release newer than production, an open PR's preview and staging fork", async () => {
    const { removed } = await prune({
      facts: factsWith({
        pullRequests: [{ commit: "pr", number: 7 }],
        releaseTags: [{ commit: "hotfix", tag: "v2.10.1" }],
        staging: "staging",
      }),
      sandboxes: [base("prod"), base("main"), base("hotfix"), base("pr"), base("staging")],
    });

    expect(removed).toStrictEqual([]);
  });

  it("removes an unnamed base with its snapshots only once it is a day old and stopped", async () => {
    const { plan } = await prune({
      sandboxes: [
        base("prod"),
        base("main"),
        base("old"),
        base("new", { createdAt: NOW - MS_PER_DAY / 2 }),
        base("building", { status: "running" }),
      ],
    });

    expect(plan.remove).toStrictEqual([
      expect.objectContaining({
        name: "code-python-old",
        snapshots: [{ id: "snap-code-python-old", sizeBytes: GIB }],
      }),
    ]);
  });

  it("removes forks left over for a day and leaves sandboxes nothing here creates", async () => {
    const day = { createdAt: NOW - 2 * MS_PER_DAY, snapshots: [], status: "stopped" };

    const { plan, removed } = await prune({
      sandboxes: [
        base("prod"),
        base("main"),
        { ...day, name: "check-1" },
        { ...day, name: "run-1" },
        { ...day, createdAt: NOW - MS_PER_DAY / 2, name: "run-2" },
        { ...day, name: "exp-fsharp" },
      ],
    });

    expect(removed).toStrictEqual(["check-1", "run-1"]);
    expect(plan.unknown.map((item) => item.name)).toStrictEqual(["exp-fsharp"]);
  });

  it("removes nothing when it can't read what production serves", async () => {
    const remove = vi.fn<(removal: Removal) => Promise<void>>();

    await expect(
      pruneSandboxBases({
        dryRun: false,
        namesAt: () => Promise.resolve([]),
        now: NOW,
        readFacts: () => Promise.reject(new Error("api.vercel.com: HTTP 500")),
        readSandboxes: () => Promise.resolve({ sandboxes: [base("old")], strays: [] }),
        remove,
        write: () => {},
      }),
    ).rejects.toThrow("HTTP 500");

    expect(remove).not.toHaveBeenCalled();
  });

  it("removes nothing when production names a base that doesn't exist", async () => {
    await expect(prune({ sandboxes: [base("main"), base("old")] })).rejects.toThrow(
      "code-python-prod",
    );
  });

  it("removes nothing when production names no bases", async () => {
    await expect(
      prune({ namesAt: () => Promise.resolve([]), sandboxes: [base("prod"), base("old")] }),
    ).rejects.toThrow("Production names no bases");
  });

  it("removes nothing when production doesn't serve a release tag", async () => {
    const facts = factsWith({ production: { ...production, ref: "main" } });

    await expect(prune({ facts, sandboxes: [base("prod"), base("old")] })).rejects.toThrow(
      "not a release tag",
    );
  });

  it("lists what it would remove without removing it on a dry run", async () => {
    const { plan, removed } = await prune({
      dryRun: true,
      sandboxes: [base("prod"), base("main"), base("old")],
    });

    expect(plan.remove.map((item) => item.name)).toStrictEqual(["code-python-old"]);
    expect(removed).toStrictEqual([]);
  });
});
