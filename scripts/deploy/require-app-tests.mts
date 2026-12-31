import { z } from "zod";
import { github } from "./api.mts";
import { requiredEnv } from "./config.mts";

/** The job of apps-build.yml that runs the iPhone tests names each of theirs after itself. */
const TESTS = "ios-tests / ";

const runsSchema = z.object({ workflow_runs: z.array(z.object({ id: z.number() })) });

const jobsSchema = z.object({
  jobs: z.array(z.object({ conclusion: z.string().nullable(), name: z.string() })),
});

const tag = requiredEnv("GITHUB_REF_NAME");
const sha = requiredEnv("GITHUB_SHA");

const { workflow_runs: runs } = runsSchema.parse(
  await github(`actions/workflows/apps-build.yml/runs?head_sha=${sha}&per_page=20`),
);

const tests = await Promise.all(
  runs.map(async ({ id }) => {
    const { jobs } = jobsSchema.parse(await github(`actions/runs/${id}/jobs?per_page=100`));
    return { id, jobs: jobs.filter(({ name }) => name.startsWith(TESTS)) };
  }),
);

// Newest first, past a run that built nothing because the store already had this version.
const newest = tests.find(({ jobs }) => jobs.length > 0);

if (!newest) {
  throw new Error(
    `The iPhone tests never ran on ${tag}. Run: gh workflow run apps-build.yml --ref ${tag}`,
  );
}

// The tests' own jobs appear once the app they need is built.
if (
  newest.jobs.some(({ conclusion }) => conclusion === null) ||
  !newest.jobs.some(({ name }) => name.startsWith(`${TESTS}test`))
) {
  throw new Error(
    `The iPhone tests of ${tag} are still running (run ${newest.id}). Submit again once they pass.`,
  );
}

if (newest.jobs.some(({ conclusion }) => conclusion !== "success")) {
  throw new Error(
    `The iPhone tests failed on ${tag} (run ${newest.id}), so it can't go to the App Store. When the app is at fault, fix it on main and submit a newer release. When GitHub stopped them, run: gh run rerun ${newest.id} --failed`,
  );
}

process.stdout.write(`The iPhone tests passed on ${tag} (run ${newest.id}).\n`);
