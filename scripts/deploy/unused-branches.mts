import { z } from "zod";
import { MS_PER_DAY } from "../../packages/utils/src/date.ts";
import { finishAll, github, request } from "./api.mts";
import { requiredEnv } from "./config.mts";

/** Long enough for a lane or a trial to pause overnight without losing its branch. */
const UNUSED_AFTER_MS = 2 * MS_PER_DAY;

/** `main` is every other branch's home; `keep/` marks one that has to outlast its work without a PR. */
const KEPT = /^(?:main$|keep\/)/u;

const HEADS = "refs/heads/";
/** What Git calls the commit of a branch that no longer exists. */
const NO_COMMIT = "0000000000000000000000000000000000000000";

const refsSchema = z.array(z.object({ object: z.object({ sha: z.string() }), ref: z.string() }));
const activitySchema = z.array(z.object({ after: z.string(), timestamp: z.string() }));
const runsSchema = z.object({ workflow_runs: z.array(z.object({ run_started_at: z.string() })) });
const pullsSchema = z.array(z.unknown());

const deletionSchema = z.object({ errors: z.array(z.object({ message: z.string() })).optional() });

type Branch = { name: string; sha: string };

async function readBranches(): Promise<Branch[]> {
  const refs = refsSchema.parse(await github("git/matching-refs/heads/"));
  return refs.map(({ object, ref }) => ({ name: ref.slice(HEADS.length), sha: object.sha }));
}

/**
 * GitHub can list a push after the branch has already moved to it, so a branch whose newest listed
 * push isn't its commit counts as used now. Runs come newest first by when they were created, and a
 * rerun keeps its old place, so the latest start is read from all of them.
 */
async function lastUsedAt({ name, sha }: Branch): Promise<number> {
  const branch = encodeURIComponent(name);

  const [activity, runs] = await Promise.all([
    github(`activity?ref=${branch}&per_page=1`),
    github(`actions/runs?branch=${branch}&per_page=100`),
  ]);

  const push = activitySchema.parse(activity)[0];

  if (push?.after !== sha) {
    return Date.now();
  }

  const starts = runsSchema.parse(runs).workflow_runs.map((run) => Date.parse(run.run_started_at));
  return Math.max(Date.parse(push.timestamp), ...starts);
}

async function hasOpenPullRequest(name: string): Promise<boolean> {
  const branch = encodeURIComponent(name);
  const owner = requiredEnv("GITHUB_REPOSITORY").split("/")[0];

  const lists = await Promise.all([
    github(`pulls?state=open&per_page=1&head=${owner}:${branch}`),
    github(`pulls?state=open&per_page=1&base=${branch}`),
  ]);

  return lists.some((list) => pullsSchema.parse(list).length > 0);
}

/** GitHub refuses it when someone pushed since `sha` was read, which REST's deletion wouldn't. */
async function deleteBranch({ repositoryId, name, sha }: Branch & { repositoryId: string }) {
  const response = await request({
    body: {
      query:
        "mutation($input: UpdateRefsInput!) { updateRefs(input: $input) { clientMutationId } }",
      variables: {
        input: {
          refUpdates: [{ afterOid: NO_COMMIT, beforeOid: sha, name: `${HEADS}${name}` }],
          repositoryId,
        },
      },
    },
    method: "POST",
    token: requiredEnv("GH_TOKEN"),
    url: new URL("https://api.github.com/graphql"),
  });

  const { errors } = deletionSchema.parse(response);

  if (errors) {
    throw new Error(`${name}: ${errors.map(({ message }) => message).join("; ")}`);
  }
}

const dryRun = process.argv.includes("--dry-run");

async function readRepositoryId(): Promise<string> {
  const repository = await request({
    token: requiredEnv("GH_TOKEN"),
    url: new URL(`https://api.github.com/repos/${requiredEnv("GITHUB_REPOSITORY")}`),
  });

  return z.object({ node_id: z.string() }).parse(repository).node_id;
}

async function cleanUp({ name, repositoryId, sha }: Branch & { repositoryId: string }) {
  if (
    Date.now() - (await lastUsedAt({ name, sha })) < UNUSED_AFTER_MS ||
    (await hasOpenPullRequest(name))
  ) {
    return;
  }

  if (!dryRun) {
    await deleteBranch({ name, repositoryId, sha });
  }

  // The commit is how to bring one back: `git push origin <commit>:refs/heads/<name>`.
  process.stdout.write(`${dryRun ? "Would delete" : "Deleted"} ${name} (was ${sha})\n`);
}

const [branches, repositoryId] = await Promise.all([readBranches(), readRepositoryId()]);

await finishAll({
  failure: "branch(es) couldn't be checked or deleted",
  tasks: branches
    .filter(({ name }) => !KEPT.test(name))
    .map((branch) => cleanUp({ ...branch, repositoryId })),
});
