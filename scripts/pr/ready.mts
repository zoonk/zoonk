import { execFileSync } from "node:child_process";
import { type PullRequest, type PullRequestRef } from "./hand-back-github.mts";
import { type Verdict, settleHandBack } from "./hand-back.mts";

const DEADLINE_MS = 1_800_000;
const SHORT_SHA = 10;

export function notReadyMessage({ pr, verdict }: { pr: PullRequest; verdict: Verdict }): string {
  const lines = [
    ...verdict.problems,
    ...(verdict.waiting.length > 0 ? [`still running: ${verdict.waiting.join(", ")}`] : []),
  ];

  return [
    `#${pr.number} isn't ready to hand back (${pr.url}):`,
    ...lines.map((line) => `- ${line}`),
    ...(pr.threads.length > 0
      ? [
          "Judge and answer each review comment and resolve its thread (zoonk-pull-request, step 3), then push the fixes in one batch.",
        ]
      : []),
    `Run \`pnpm pr:ready ${pr.number}\` before handing back: it waits for CI and the AI reviewers and passes only when the PR can be handed back.`,
  ].join("\n");
}

function refFromArgs(): PullRequestRef {
  const number = Number(process.argv[2]);

  if (Number.isInteger(number) && number > 0) {
    return { number };
  }

  return { branch: execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim() };
}

async function readyReport(): Promise<{ message: string; ready: boolean }> {
  const result = await settleHandBack({
    deadline: Date.now() + DEADLINE_MS,
    includeChecks: true,
    ref: refFromArgs(),
  });

  if (!result) {
    return {
      message: "No open pull request for this branch. Pass its number: `pnpm pr:ready <pr>`.",
      ready: false,
    };
  }

  const { pr, verdict } = result;

  if (verdict.problems.length > 0 || verdict.waiting.length > 0) {
    return { message: notReadyMessage({ pr, verdict }), ready: false };
  }

  return {
    message: `Ready to hand back: #${pr.number} at ${pr.head.slice(0, SHORT_SHA)}. No check failed or still running, the AI reviewers finished, every review thread is resolved.`,
    ready: true,
  };
}

if (import.meta.main) {
  const { message, ready } = await readyReport();
  (ready ? process.stdout : process.stderr).write(`${message}\n`);
  process.exitCode = ready ? 0 : 1;
}
