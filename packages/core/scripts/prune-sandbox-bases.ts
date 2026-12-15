import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { APIError, Sandbox, Snapshot } from "@vercel/sandbox";
import { inWaves } from "@zoonk/utils/waves";
import { z } from "zod";
import {
  type PruneFacts,
  ROLLBACK_RELEASES,
  type Removal,
  type SandboxRecord,
  type SandboxSnapshot,
  pruneSandboxBases,
  rollbackCandidates,
} from "../src/library/activities/programs/prune-sandbox-bases";

/** The API project forks the bases; see `scripts/deploy/config.mts`. */
const PRODUCTION_DOMAIN = "api.zoonk.com";
const STAGING_DOMAIN = "api.zoonk.dev";
/** What a base's name is computed from; a commit is read only for this folder. */
const PROGRAMS_DIR = "packages/core/src/library/activities/programs";
const API_TIMEOUT_MS = 60_000;
const PAGE_SIZE = 100;
const HTTP_NOT_FOUND = 404;
const MAX_CONCURRENT_LISTS = 16;

function requiredEnv(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing ${name}`);
  }

  return value;
}

const dryRun = process.argv.includes("--dry-run");
const teamId = requiredEnv("VERCEL_ORG_ID");
const projectId = requiredEnv("VERCEL_PROJECT_ID_API");
const token = requiredEnv("VERCEL_TOKEN");
const repository = requiredEnv("GITHUB_REPOSITORY");
const githubToken = requiredEnv("GH_TOKEN");
const credentials = { projectId, teamId, token };

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

function git(args: string[]) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

async function getJson({ headers, url }: { headers: Record<string, string>; url: URL }) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(API_TIMEOUT_MS) });

  if (!response.ok) {
    throw new Error(`${url.hostname}${url.pathname}: HTTP ${response.status}`);
  }

  const data: unknown = await response.json();
  return data;
}

function vercel(path: string, query: Record<string, string> = {}) {
  const url = new URL(path, "https://api.vercel.com");
  url.search = new URLSearchParams({ teamId, ...query }).toString();
  return getJson({ headers: { authorization: `Bearer ${token}` }, url });
}

function github(path: string, query: Record<string, string>) {
  const url = new URL(`/repos/${repository}/${path}`, "https://api.github.com");
  url.search = new URLSearchParams(query).toString();
  return getJson({ headers: { authorization: `Bearer ${githubToken}` }, url });
}

const deploymentSchema = z.object({
  createdAt: z.number(),
  meta: z.object({ githubCommitRef: z.string(), githubCommitSha: z.string() }),
});

/** The deployment a domain serves now, read from Vercel's alias, which follows promotions and rollbacks. */
async function served(domain: string) {
  const { createdAt, meta } = deploymentSchema.parse(await vercel(`/v13/deployments/${domain}`));
  return { commit: meta.githubCommitSha, createdAt, ref: meta.githubCommitRef };
}

const historySchema = z.object({
  deployments: z.array(
    z.object({
      created: z.number(),
      meta: z.object({ githubCommitRef: z.string(), githubCommitSha: z.string() }),
      readySubstate: z.string().optional(),
    }),
  ),
  pagination: z.object({ next: z.number().nullable() }),
});

/** Paged back until the rollback window holds its releases, however many builds never went live. */
async function productionHistory(
  production: PruneFacts["production"],
  until?: number,
): Promise<PruneFacts["productionHistory"]> {
  const { deployments, pagination } = historySchema.parse(
    await vercel("/v7/deployments", {
      limit: String(PAGE_SIZE),
      projectId,
      state: "READY",
      target: "production",
      ...(until === undefined ? {} : { until: String(until) }),
    }),
  );

  const history = deployments.map(({ created, meta, readySubstate }) => ({
    commit: meta.githubCommitSha,
    createdAt: created,
    promoted: readySubstate === "PROMOTED",
    ref: meta.githubCommitRef,
  }));

  const covered =
    rollbackCandidates({ production, productionHistory: history }).length >= ROLLBACK_RELEASES;

  return covered || pagination.next === null
    ? history
    : [...history, ...(await productionHistory(production, pagination.next))];
}

const pullsSchema = z.array(
  z.object({
    head: z.object({ repo: z.object({ full_name: z.string() }).nullable(), sha: z.string() }),
    number: z.number(),
  }),
);

async function openPullRequests(page = 1): Promise<{ commit: string; number: number }[]> {
  const pulls = pullsSchema.parse(
    await github("pulls", { page: String(page), per_page: String(PAGE_SIZE), state: "open" }),
  );

  const own = pulls.flatMap((pull) =>
    pull.head.repo?.full_name === repository
      ? [{ commit: pull.head.sha, number: pull.number }]
      : [],
  );

  return pulls.length < PAGE_SIZE ? own : [...own, ...(await openPullRequests(page + 1))];
}

function releaseTags() {
  const tags = new Map<string, string>();

  for (const line of git(["ls-remote", "--tags", "origin", "refs/tags/v*"]).split("\n")) {
    const [commit = "", ref = ""] = line.split("\t");
    const tag = ref.replace("refs/tags/", "");

    if (tag.endsWith("^{}") || !tags.has(tag)) {
      tags.set(tag.replace("^{}", ""), commit);
    }
  }

  return [...tags].map(([tag, commit]) => ({ commit, tag }));
}

/** Whether git has a commit, without fetching it. */
function resolves(object: string) {
  try {
    git(["rev-parse", "--verify", "--quiet", object]);
    return true;
  } catch {
    return false;
  }
}

function fetchCommits(commits: string[]) {
  const missing = [...new Set(commits)].filter((commit) => !resolves(`${commit}^{commit}`));

  if (missing.length > 0) {
    git(["fetch", "--no-tags", "--no-write-fetch-head", "origin", ...missing]);
  }
}

async function readFacts(): Promise<PruneFacts> {
  if (git(["rev-parse", "--is-shallow-repository"]) === "true") {
    throw new Error("Pruning reads main's history since production: check out with fetch-depth 0");
  }

  const [production, staging, pullRequests] = await Promise.all([
    served(PRODUCTION_DOMAIN),
    served(STAGING_DOMAIN),
    openPullRequests(),
  ]);

  const history = await productionHistory(production);

  git(["fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  fetchCommits([production.commit]);

  const mainCommits = [
    git(["rev-parse", "origin/main"]),
    ...git(["rev-list", "origin/main", `^${production.commit}`, "--", PROGRAMS_DIR])
      .split("\n")
      .filter(Boolean),
  ];

  const facts = {
    mainCommits,
    production,
    productionHistory: history,
    pullRequests,
    releaseTags: releaseTags(),
    staging: staging.commit,
  };

  fetchCommits([
    ...history.map((deployment) => deployment.commit),
    ...facts.releaseTags.map((tag) => tag.commit),
    ...pullRequests.map((pull) => pull.commit),
    staging.commit,
  ]);

  return facts;
}

const languageIdsSchema = z.array(z.string()).nonempty();

const baseNameSchema = z.custom<(language: string) => unknown>(
  (value) => typeof value === "function",
  "the commit's sandbox-bases.ts has no sandboxBaseName",
);

const extracted = mkdtempSync(join(tmpdir(), "sandbox-bases-"));
const namesByTree = new Map<string, Promise<string[]>>();

/**
 * Names the bases a commit forks by running that commit's own naming code: the hash comes from
 * its recipes, so only its code can say it.
 */
async function readNames(commit: string, tree: string) {
  const dir = join(extracted, tree);
  const archive = join(extracted, `${tree}.tar`);

  mkdirSync(join(dir, "packages/core"), { recursive: true });
  git(["archive", "--output", archive, commit, PROGRAMS_DIR]);
  execFileSync("tar", ["-xf", archive, "-C", dir]);
  symlinkSync(join(root, "packages/core/node_modules"), join(dir, "packages/core/node_modules"));

  const load = (file: string): Promise<Record<string, unknown>> =>
    import(pathToFileURL(join(dir, PROGRAMS_DIR, file)).href);

  const [languages, bases] = await Promise.all([
    load("program-languages.ts"),
    load("sandbox-bases.ts"),
  ]);

  const sandboxBaseName = baseNameSchema.parse(bases.sandboxBaseName);

  return languageIdsSchema
    .parse(languages.SANDBOX_LANGUAGE_IDS)
    .map((id) => z.string().parse(sandboxBaseName(id)));
}

/**
 * A commit from before the code runner, such as an old staging deployment, forks no bases: its tree
 * lists no naming file. A commit git can't read stops the prune.
 */
function namesAt(commit: string): Promise<string[]> {
  if (!git(["ls-tree", "--name-only", commit, "--", `${PROGRAMS_DIR}/sandbox-bases.ts`])) {
    return Promise.resolve([]);
  }

  const tree = git(["rev-parse", `${commit}:${PROGRAMS_DIR}`]);
  const names = namesByTree.get(tree) ?? readNames(commit, tree);
  namesByTree.set(tree, names);
  return names;
}

async function createdSnapshots(name?: string): Promise<SandboxSnapshot[]> {
  const pages = await Snapshot.list({ ...credentials, name });
  const snapshots = await pages.toArray();

  return snapshots
    .filter((snapshot) => snapshot.status === "created")
    .map(({ id, sizeBytes }) => ({ id, sizeBytes }));
}

async function readSandboxes() {
  const pages = await Sandbox.list(credentials);
  const listed = await pages.toArray();

  const sandboxes: SandboxRecord[] = await inWaves(
    listed,
    MAX_CONCURRENT_LISTS,
    async ({ createdAt, name, status }) => ({
      createdAt,
      name,
      snapshots: name.startsWith("code-") ? await createdSnapshots(name) : [],
      status,
    }),
  );

  const owned = new Set(sandboxes.flatMap((sandbox) => sandbox.snapshots.map(({ id }) => id)));
  const all = await createdSnapshots();
  const strays = all.filter((snapshot) => !owned.has(snapshot.id));

  return { sandboxes, strays };
}

async function unlessGone(deletion: () => Promise<void>) {
  try {
    await deletion();
  } catch (error) {
    if (!(error instanceof APIError && error.response.status === HTTP_NOT_FOUND)) {
      throw error;
    }
  }
}

/** Snapshots first: deleting a sandbox keeps its snapshots billed, and a sandbox left behind by a failure is found again next run. */
async function remove({ name, snapshots }: Removal) {
  for (const { id } of snapshots) {
    // oxlint-disable-next-line no-await-in-loop -- the sandbox goes only once every snapshot has
    await unlessGone(async () => {
      const snapshot = await Snapshot.get({ ...credentials, snapshotId: id });
      await snapshot.delete();
    });
  }

  await unlessGone(async () => {
    const sandbox = await Sandbox.get({ ...credentials, name, resume: false });
    await sandbox.delete();
  });
}

try {
  await pruneSandboxBases({
    dryRun,
    namesAt,
    now: Date.now(),
    readFacts,
    readSandboxes,
    remove,
    write: (text) => process.stdout.write(text),
  });
} finally {
  rmSync(extracted, { force: true, recursive: true });
}
