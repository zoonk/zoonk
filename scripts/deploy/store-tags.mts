import { z } from "zod";
import { github, waitFor } from "./api.mts";
import { STORES, type Store, appRelease } from "./app-release.mts";
import { requiredEnv } from "./config.mts";

const HTTP_FORBIDDEN = "HTTP 403";

const refsSchema = z.array(z.object({ object: z.object({ sha: z.string() }), ref: z.string() }));

const runSchema = z.object({
  head_branch: z.string().nullable(),
  id: z.number(),
  status: z.string(),
});

const runsSchema = z.object({ workflow_runs: z.array(runSchema) });

const jobsSchema = z.object({
  jobs: z.array(
    z.object({
      conclusion: z.string().nullable(),
      name: z.string(),
      runner_id: z.number().nullable(),
      steps: z.array(z.unknown()).optional(),
    }),
  ),
});

type Job = z.infer<typeof jobsSchema>["jobs"][number];

/** One submission: the release it was for, whether it can still reach a store, and the stores it did reach. */
export type Submission = { id: number; over: boolean; reached: Store[]; release: string };

/** A store job that waited for an approval it never got has no steps and no runner. */
export function reachedStores(jobs: Job[]): Store[] {
  return STORES.filter((store) =>
    jobs.some(
      (job) =>
        job.name === store &&
        (job.conclusion === "success" || Boolean(job.runner_id) || Boolean(job.steps?.length)),
    ),
  );
}

/**
 * Tags whose build never went to its store, so nobody has it and the API can stop keeping its contract. A tag no
 * submission names, such as the first builds', stays.
 */
export function unusedTags(tags: string[], submissions: Submission[]): string[] {
  return tags.filter((tag) => {
    const store = STORES.find((name) => tag.startsWith(`${name}-`));
    const own = submissions.filter(({ release }) => tag === `${store}-${release}`);

    return (
      store !== undefined &&
      own.length > 0 &&
      own.every(({ over, reached }) => over && !reached.includes(store))
    );
  });
}

async function readTags() {
  const refs = await Promise.all(
    STORES.map((store) => github(`git/matching-refs/tags/${store}-v`)),
  );

  return new Map(
    refs
      .flatMap((list) => refsSchema.parse(list))
      .map(({ object, ref }) => [ref.replace("refs/tags/", ""), object.sha]),
  );
}

async function readRuns() {
  const runs = await github("actions/workflows/apps-submit.yml/runs?per_page=100");
  return runsSchema.parse(runs).workflow_runs;
}

async function readSubmission(run: z.infer<typeof runSchema>): Promise<Submission> {
  const { jobs } = jobsSchema.parse(
    await github(`actions/runs/${run.id}/jobs?filter=all&per_page=100`),
  );

  return {
    id: run.id,
    over: run.status === "completed",
    reached: reachedStores(jobs),
    release: run.head_branch ?? "",
  };
}

/** `ending` is the run that's asking, once none of its store jobs can start anymore. */
async function deleteUnusedTags(ending?: number) {
  const [tags, runs] = await Promise.all([readTags(), readRuns()]);
  const names = [...tags.keys()];
  const tagged = runs.filter((run) => names.some((tag) => tag.endsWith(`-${run.head_branch}`)));
  const submissions = await Promise.all(tagged.map((run) => readSubmission(run)));

  const unused = unusedTags(
    names,
    submissions.map((item) => (item.id === ending ? { ...item, over: true } : item)),
  );

  await Promise.all(unused.map((tag) => github(`git/refs/tags/${tag}`, { method: "DELETE" })));

  for (const tag of unused) {
    process.stdout.write(`Deleted ${tag}: that build never went to its store.\n`);
  }
}

async function cancelRun(id: number) {
  await github(`actions/runs/${id}/cancel`, { method: "POST" });

  await waitFor({
    check: async () => {
      const { status } = runSchema.parse(await github(`actions/runs/${id}`));
      return status === "completed" || undefined;
    },
    description: `run ${id} to stop`,
  });

  process.stdout.write(`Canceled run ${id}, which was still waiting for approval.\n`);
}

async function createTag({
  sha,
  tag,
  tags,
}: {
  sha: string;
  tag: string;
  tags: Map<string, string>;
}) {
  const existing = tags.get(tag);

  if (existing === sha) {
    return;
  }

  if (existing) {
    throw new Error(`${tag} already points at ${existing}, not at this release's ${sha}.`);
  }

  try {
    await github("git/refs", { body: { ref: `refs/tags/${tag}`, sha }, method: "POST" });
  } catch (error) {
    if (error instanceof Error && error.message.includes(HTTP_FORBIDDEN)) {
      // GitHub can refuse a workflow's token a tag on a commit whose workflow files aren't main's.
      throw new Error(
        `GitHub didn't let this workflow create ${tag}. Create both tags with your own login, then re-run it:\n${STORES.map((store) => `gh api repos/${requiredEnv("GITHUB_REPOSITORY")}/git/refs -f ref=refs/tags/${store}-${requiredEnv("GITHUB_REF_NAME")} -f sha=${sha}`).join("\n")}`,
        { cause: error },
      );
    }

    throw error;
  }
}

/** Puts this release's builds under the contract check every pull request runs, in place of a submission nobody approved. */
async function protect() {
  const own = Number(requiredEnv("GITHUB_RUN_ID"));
  const runs = await readRuns();
  // `waiting` is for the approval, and `pending` for another submission to leave the store.
  const waiting = runs.filter((run) => run.id < own && ["pending", "waiting"].includes(run.status));
  await Promise.all(waiting.map((run) => cancelRun(run.id)));
  await deleteUnusedTags();

  const tags = await readTags();
  const sha = requiredEnv("GITHUB_SHA");

  await Promise.all(
    appRelease(requiredEnv("GITHUB_REF_NAME")).tags.map((tag) => createTag({ sha, tag, tags })),
  );
}

if (import.meta.main) {
  const [command] = process.argv.slice(2);

  if (command === "protect") {
    await protect();
  } else if (command === "clean") {
    await deleteUnusedTags(Number(requiredEnv("GITHUB_RUN_ID")));
  } else {
    throw new Error("Use `store-tags.mts protect` or `store-tags.mts clean`.");
  }
}
