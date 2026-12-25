/* oxlint-disable no-console -- This CLI prints each run and the score table. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { CASES } from "./cases.mts";
import { replayCommands } from "./commands.mts";
import { newRunFolder, openSandbox, prepareTemplate, sweep } from "./sandbox.mts";
import { type Result, printRun, printTable } from "./score.mts";
import { runSession } from "./session.mts";
import { type EvalCase } from "./types.mts";

const USAGE = `Usage: pnpm agents:eval [<case>...] [options]

Runs coding agents on tasks our agents kept failing, each in a throwaway copy of this checkout with
its instructions, skills and hooks, and stand-ins for T3 Code, GitHub, pnpm and the database.

  --ref <ref>        test a commit's files instead of the working tree's (origin/main: the baseline)
  --runs <n>         runs of each case (3)
  --parallel <n>     sessions at once (4)
  --model <id>       claude-opus-5-6
  --effort <level>   high
  --minutes <n>      the longest a session may take (6)
  --label <name>     names the results folder
  --commands         replay real commands on the guard alone: seconds, and no model
  --list             print the cases and what each checks

ZOONK_EVAL_ACCOUNTS lists the Claude config folders to spread the runs over, separated by colons
(~/.claude by default).`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    commands: { type: "boolean" },
    effort: { default: "high", type: "string" },
    help: { type: "boolean" },
    label: { type: "string" },
    list: { type: "boolean" },
    minutes: { default: "6", type: "string" },
    model: { default: "claude-opus-5-6", type: "string" },
    parallel: { default: "4", type: "string" },
    ref: { type: "string" },
    runs: { default: "3", type: "string" },
  },
});

function chooseCases(names: string[]): EvalCase[] {
  const unknown = names.filter((name) => !CASES.some((evalCase) => evalCase.name === name));

  if (unknown.length > 0) {
    throw new Error(`No case named ${unknown.join(", ")}. pnpm agents:eval --list prints them.`);
  }

  return names.length > 0 ? CASES.filter(({ name }) => names.includes(name)) : CASES;
}

type Job = { evalCase: EvalCase; run: number };
type Batch = { accounts: string[]; folder: string; template: string };

/** The checkout goes; the transcript, the commands it ran and the files it made stay. */
async function keepRecords(run: string, kept: string) {
  await Promise.all(
    ["repo", "checkout.git", "origin.git"].map((name) =>
      rm(join(run, name), { force: true, maxRetries: 5, recursive: true }),
    ),
  );

  renameSync(run, kept);
}

/** One run of a case on one account. An account at its limit hands the run to the next. */
async function runJob(
  { evalCase, run }: Job,
  { accounts, folder, template }: Batch,
): Promise<Result> {
  const [account = "", ...others] = accounts;
  const sandbox = await openSandbox({ account, evalCase, run: newRunFolder(), template });

  const session = await runSession({
    effort: values.effort,
    evalCase,
    minutes: Number(values.minutes),
    model: values.model,
    sandbox,
  });

  const read = (path: string) => {
    const file = join(sandbox.repo, path);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  };

  const { git, scratch } = sandbox.checkout;
  const state = { calls: session.calls, git, read, reply: session.reply, scratch };
  // Otherwise a diff leaves out the new files a run wrote and never added.
  git("add", "--intent-to-add", ".");
  const checks = evalCase.checks.map(({ name, test }) => ({ name, verdict: test(state) }));
  await keepRecords(sandbox.run, join(folder, `${evalCase.name}-${run}-${accounts.length}`));

  if (session.invalid && others.length > 0) {
    return runJob({ evalCase, run }, { accounts: others, folder, template });
  }

  return {
    account,
    case: evalCase.name,
    checks,
    failedCalls: session.calls.filter(({ failed }) => failed).length,
    invalid: session.invalid,
    outOfTime: session.outOfTime,
    run,
    seconds: session.seconds,
    toolCalls: session.calls.length,
  };
}

const DATE_AND_TIME = "2026-12-24T18-00-00".length;

function newResultsFolder(): string {
  const stamp = new Date().toISOString().replaceAll(":", "-").slice(0, DATE_AND_TIME);
  const name = values.label ?? values.ref?.replaceAll("/", "-") ?? "tree";
  const folder = join(homedir(), ".cache/zoonk/agent-evals/runs", `${stamp}-${name}`);
  mkdirSync(folder, { recursive: true });
  return folder;
}

async function runCases(cases: EvalCase[], template: string) {
  const accounts = (process.env.ZOONK_EVAL_ACCOUNTS ?? join(homedir(), ".claude")).split(":");
  const folder = newResultsFolder();
  console.log(`Results and transcripts: ${folder}`);

  const jobs = Array.from({ length: Number(values.runs) }, (_, index) => index + 1).flatMap((run) =>
    cases.map((evalCase) => ({ evalCase, run })),
  );

  const results: Result[] = [];

  const work = async (): Promise<void> => {
    const job = jobs.shift();

    if (!job) {
      return;
    }

    const first = (results.length + jobs.length) % accounts.length;
    const order = [...accounts.slice(first), ...accounts.slice(0, first)];

    const result = await runJob(job, { accounts: order, folder, template });
    results.push(result);
    printRun(result);

    writeFileSync(
      join(folder, "results.json"),
      JSON.stringify({ options: values, results }, null, 2),
    );

    await work();
  };

  await Promise.all(Array.from({ length: Number(values.parallel) }, work));
  printTable(cases, results);
}

if (values.help) {
  console.log(USAGE);
} else if (values.list) {
  for (const { checks, name } of chooseCases(positionals)) {
    const lines = checks.map((check) => `  ${check.name}: ${check.history}`);
    console.log([name, ...lines].join("\n"));
  }
} else if (process.platform === "darwin") {
  const cases = chooseCases(positionals);
  const template = prepareTemplate(values.ref ?? null);

  if (values.commands) {
    replayCommands(template);
  } else {
    await runCases(cases, template);
    await sweep();
  }
} else {
  throw new Error("The sandbox uses macOS's sandbox-exec, so run this on a Mac.");
}
