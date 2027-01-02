import { execFile } from "node:child_process";
import { promisify } from "node:util";

/**
 * How long the checks of the last pull requests took, from the first job created to the last one ended, and which
 * jobs ended last: `pnpm ci:times [how many]`. Leaves out runs that were cancelled, failed or ran again.
 */
const DEFAULT_COUNT = 20;
const MOST_MINUTES = 6;
const SHOWN_JOBS = 3;
const MS_PER_MINUTE = 60_000;
const LOG_BYTES = 100_000_000;

/** Started by hand, or not about the change. */
const LEFT_OUT = new Set(["PR Preview", "PR Title", "Prove PR"]);

type Run = { head_branch: string; head_sha: string; id: number; name: string; run_attempt: number };

type Job = {
  completed_at: string;
  conclusion: string | null;
  created_at: string;
  name: string;
  started_at: string;
};

const runCommand = promisify(execFile);

async function read<Answer>(path: string): Promise<Answer> {
  const { stdout } = await runCommand("gh", ["api", `repos/{owner}/{repo}/actions/${path}`], {
    maxBuffer: LOG_BYTES,
  });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- GitHub's documented answers.
  return JSON.parse(stdout) as Answer;
}

async function timeChecks({ head_branch: branch, head_sha: sha }: Run) {
  const { workflow_runs: runs } = await read<{ workflow_runs: Run[] }>(
    `runs?head_sha=${sha}&event=pull_request&per_page=100`,
  );

  const own = runs.filter(({ name }) => !LEFT_OUT.has(name));

  const answers = await Promise.all(
    own.map(({ id }) => read<{ jobs: Job[] }>(`runs/${id}/jobs?per_page=100`)),
  );

  const jobs = answers
    .flatMap((answer) => answer.jobs)
    .filter(({ conclusion }) => conclusion !== "skipped");

  if (own.some((run) => run.run_attempt > 1) || jobs.some((job) => job.conclusion !== "success")) {
    return [];
  }

  const began = Math.min(...jobs.map((job) => Date.parse(job.created_at)));
  const toMinutes = (at: string) => (Date.parse(at) - began) / MS_PER_MINUTE;
  const last = jobs.toSorted((a, b) => b.completed_at.localeCompare(a.completed_at));

  return [
    {
      branch,
      last: last
        .slice(0, SHOWN_JOBS)
        .map((job) => `${job.name} ${toMinutes(job.completed_at).toFixed(1)}`),
      minutes: toMinutes(last[0]?.completed_at ?? ""),
    },
  ];
}

const count = Number(process.argv[2] ?? DEFAULT_COUNT);

const { workflow_runs: recent } = await read<{ workflow_runs: Run[] }>(
  `workflows/vitest.yml/runs?event=pull_request&status=success&per_page=${count}`,
);

const times = (await Promise.all(recent.map((run) => timeChecks(run)))).flat();

for (const { branch, last, minutes } of times.toSorted((a, b) => b.minutes - a.minutes)) {
  process.stdout.write(`${minutes.toFixed(1)} min  ${branch}: ${last.join(", ")}\n`);
}

const over = times.filter(({ minutes }) => minutes > MOST_MINUTES).length;
process.stdout.write(`${over} of ${times.length} took over ${MOST_MINUTES} minutes.\n`);
