import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";

/**
 * A rollback reruns an older release's Production Release or promotes an older production
 * deployment, and neither builds bases, so the releases before production keep theirs.
 */
export const ROLLBACK_RELEASES = 3;

/**
 * Nothing younger goes: a build, a check or a learner's run the facts don't show yet (a local
 * `sandbox:build`, a fork being reused) may still be using it.
 */
const AGE_FLOOR_MS = MS_PER_DAY;

const MAX_CONCURRENT_REMOVALS = 8;
const SHORT_SHA_LENGTH = 7;
const BYTES_PER_GIB = 1024 ** 3;

/** Forks that check a base or run a learner's program; none outlives its run by a day. */
const FORK_PREFIXES = ["check-", "run-"];
const IDLE_STATUSES = new Set(["stopped", "failed", "aborted"]);

type Deployment = { commit: string; createdAt: number; ref: string };

/** `promoted` once it served production: a build left staged when another app's failed never did. */
type ProductionDeployment = Deployment & { promoted: boolean };

export type PruneFacts = {
  /** What the API's production domain serves now. */
  production: Deployment;
  /** The API's ready production deployments, newest first, back to the rollback window's oldest release. */
  productionHistory: ProductionDeployment[];
  /** What the API's staging domain serves now. */
  staging: string;
  /** `main`'s head and each later commit since production that changed the bases' code: any can be released. */
  mainCommits: string[];
  releaseTags: { commit: string; tag: string }[];
  /** Heads of open same-repository pull requests, which a preview deploys. */
  pullRequests: { commit: string; number: number }[];
};

type KeptCommit = { commit: string; reason: string };

export type SandboxSnapshot = { id: string; sizeBytes: number };

export type SandboxRecord = {
  name: string;
  createdAt: number;
  status: string;
  snapshots: SandboxSnapshot[];
};

export type Removal = { name: string; snapshots: SandboxSnapshot[]; why: string };

type PrunePlan = {
  keep: { name: string; reasons: string[]; snapshots: SandboxSnapshot[] }[];
  remove: Removal[];
  unknown: { name: string; why: string }[];
};

function tagVersion(tag: string): [number, number, number] | null {
  const groups = /^v(?<major>\d+)\.(?<minor>\d+)(?:\.(?<patch>\d+))?$/u.exec(tag)?.groups;
  return groups ? [Number(groups.major), Number(groups.minor), Number(groups.patch ?? 0)] : null;
}

function isNewer(left: [number, number, number], right: [number, number, number]) {
  return (left[0] - right[0] || left[1] - right[1] || left[2] - right[2]) > 0;
}

export function rollbackCandidates({
  production,
  productionHistory,
}: Pick<PruneFacts, "production" | "productionHistory">): KeptCommit[] {
  const older = productionHistory
    .filter((deployment) => deployment.promoted)
    .filter((deployment) => deployment.createdAt < production.createdAt)
    .filter((deployment) => deployment.commit !== production.commit)
    .toSorted((left, right) => right.createdAt - left.createdAt);

  const releases = [...new Map(older.map((item) => [item.commit, item])).values()];

  return releases
    .slice(0, ROLLBACK_RELEASES)
    .map((deployment) => ({ commit: deployment.commit, reason: `rollback to ${deployment.ref}` }));
}

/** A tag newer than production may be releasing now, a hotfix outside `main` included. */
function upcomingReleases({ production, releaseTags }: PruneFacts): KeptCommit[] {
  const served = tagVersion(production.ref);

  if (!served) {
    throw new Error(`Production serves ${production.ref}, not a release tag`);
  }

  return releaseTags.flatMap(({ commit, tag }) => {
    const version = tagVersion(tag);
    return version && isNewer(version, served) ? [{ commit, reason: `release ${tag}` }] : [];
  });
}

/** Every commit something can fork bases from: what production and staging serve, a rollback, a release, `main` and previews. */
function keptCommits(facts: PruneFacts): KeptCommit[] {
  return [
    { commit: facts.production.commit, reason: `production ${facts.production.ref}` },
    ...rollbackCandidates(facts),
    ...upcomingReleases(facts),
    ...facts.mainCommits.map((commit, index) => ({
      commit,
      reason: index === 0 ? "main" : `main at ${commit.slice(0, SHORT_SHA_LENGTH)}`,
    })),
    { commit: facts.staging, reason: "staging" },
    ...facts.pullRequests.map(({ commit, number }) => ({ commit, reason: `PR #${number}` })),
  ];
}

function removalReason({ now, sandbox }: { now: number; sandbox: SandboxRecord }) {
  if (sandbox.name.startsWith("code-")) {
    return "no deployment, release, main or open PR names it";
  }

  return FORK_PREFIXES.some((prefix) => sandbox.name.startsWith(prefix))
    ? `a fork left over ${Math.floor((now - sandbox.createdAt) / MS_PER_DAY)} days ago`
    : null;
}

function planPrune({
  kept,
  now,
  productionNames,
  sandboxes,
}: {
  kept: Map<string, string[]>;
  now: number;
  productionNames: string[];
  sandboxes: SandboxRecord[];
}): PrunePlan {
  if (productionNames.length === 0) {
    throw new Error("Production names no bases, so the names read from commits can't be trusted");
  }

  const existing = new Set(sandboxes.map((sandbox) => sandbox.name));
  const missing = productionNames.filter((name) => !existing.has(name));

  if (missing.length > 0) {
    throw new Error(
      `Production names bases that don't exist (${missing.join(", ")}), so the names read from its commit can't be trusted`,
    );
  }

  const plan: PrunePlan = { keep: [], remove: [], unknown: [] };

  for (const sandbox of sandboxes) {
    const reasons = kept.get(sandbox.name);
    const why = removalReason({ now, sandbox });

    if (reasons) {
      plan.keep.push({ name: sandbox.name, reasons, snapshots: sandbox.snapshots });
    } else if (!why) {
      plan.unknown.push({ name: sandbox.name, why: "nothing in this repository creates it" });
    } else if (now - sandbox.createdAt < AGE_FLOOR_MS || !IDLE_STATUSES.has(sandbox.status)) {
      plan.keep.push({
        name: sandbox.name,
        reasons: ["new or running"],
        snapshots: sandbox.snapshots,
      });
    } else {
      plan.remove.push({ name: sandbox.name, snapshots: sandbox.snapshots, why });
    }
  }

  return plan;
}

function gib(snapshots: SandboxSnapshot[]) {
  const bytes = snapshots.reduce((sum, snapshot) => sum + snapshot.sizeBytes, 0);
  return `${(bytes / BYTES_PER_GIB).toFixed(2)} GiB`;
}

function describe({ plan, strays }: { plan: PrunePlan; strays: SandboxSnapshot[] }) {
  const lines = [
    ...plan.keep.map(
      ({ name, reasons, snapshots }) =>
        `keep    ${name}  ${gib(snapshots)}  (${reasons.join("; ")})`,
    ),
    ...plan.remove.map(
      ({ name, snapshots, why }) => `remove  ${name}  ${gib(snapshots)}  (${why})`,
    ),
    ...plan.unknown.map(({ name, why }) => `leave   ${name}  (${why})`),
    ...strays.map(
      ({ id, sizeBytes }) =>
        `leave   ${id}  ${gib([{ id, sizeBytes }])}  (a snapshot no sandbox owns)`,
    ),
    `Keeping ${plan.keep.length} sandboxes, ${gib(plan.keep.flatMap((item) => item.snapshots))}`,
    `Removing ${plan.remove.length} sandboxes, ${gib(plan.remove.flatMap((item) => item.snapshots))}`,
    `Leaving ${plan.unknown.length} sandboxes and ${strays.length} snapshots nothing here creates`,
  ];

  return `${lines.join("\n")}\n`;
}

/**
 * Removes the code runner bases nothing can fork any more, with their snapshots, and the forks
 * left behind. It reads every fact before it removes anything, so a fact it can't read prunes
 * nothing.
 */
export async function pruneSandboxBases({
  dryRun,
  namesAt,
  now,
  readFacts,
  readSandboxes,
  remove,
  write,
}: {
  dryRun: boolean;
  namesAt: (commit: string) => Promise<string[]>;
  now: number;
  readFacts: () => Promise<PruneFacts>;
  readSandboxes: () => Promise<{ sandboxes: SandboxRecord[]; strays: SandboxSnapshot[] }>;
  remove: (removal: Removal) => Promise<void>;
  write: (text: string) => void;
}) {
  const facts = await readFacts();
  const kept = new Map<string, string[]>();

  for (const { commit, reason } of keptCommits(facts)) {
    // oxlint-disable-next-line no-await-in-loop -- commits sharing the bases' code read their names once
    for (const name of await namesAt(commit)) {
      kept.set(name, [...new Set([...(kept.get(name) ?? []), reason])]);
    }
  }

  const productionNames = await namesAt(facts.production.commit);
  const { sandboxes, strays } = await readSandboxes();
  const plan = planPrune({ kept, now, productionNames, sandboxes });

  write(describe({ plan, strays }));

  if (dryRun) {
    write("Dry run: nothing removed\n");
    return plan;
  }

  const results = await inWaves(plan.remove, MAX_CONCURRENT_REMOVALS, (removal) =>
    safeAsync(() => remove(removal)),
  );

  const failures = results.flatMap((result) => result.error ?? []);

  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      `${failures.length} removals failed; the next run retries them`,
    );
  }

  write(`Removed ${plan.remove.length} sandboxes\n`);
  return plan;
}
