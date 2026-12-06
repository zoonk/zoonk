import { type PrFacts, readPrFacts } from "./pr-facts.mts";

export type PrProgress = { failed: string[]; problems: string[]; running: string[] };

const SHOWN_NAMES = 8;
const NAME_LENGTH = 80;
const REVIEWER_START_SECONDS = 300;

const CLOSES_ISSUE =
  /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:[\w.-]+\/[\w.-]+#\d+|#\d+|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+)/iu;

const OUTCOME_HEADING = /^#{1,6}\s+Outcome\s*$/imu;

/** A PR that closes an issue states the learner's outcome on the issue's case (zoonk-address-issue, "Check it on the case"). */
export function lacksOutcome(body: string): boolean {
  return CLOSES_ISSUE.test(body) && !OUTCOME_HEADING.test(body);
}

export function prProgress(facts: PrFacts): PrProgress {
  const reported = new Set(facts.checks.map((check) => check.name));
  const runningChecks = facts.checks.filter((check) => check.outcome === "running");
  const workflowsWithRunningChecks = new Set(runningChecks.map((check) => check.workflow));

  const running = [
    ...facts.requiredChecks
      .filter((name) => !reported.has(name))
      .map((name) => `${name} (required, not reported yet)`),
    ...(facts.checks.length === 0 && facts.runningWorkflows.length === 0
      ? ["CI (nothing has reported on this commit yet)"]
      : []),
    ...facts.reviewersWorking.map((reviewer) => `${reviewer} review`),
    ...(!facts.isDraft && facts.secondsSinceReviewRequested < REVIEWER_START_SECONDS
      ? facts.reviewersNotStarted.map((reviewer) => `${reviewer} review (not started yet)`)
      : []),
    ...runningChecks.map((check) => check.name),
    ...facts.runningWorkflows
      .filter((name) => !workflowsWithRunningChecks.has(name))
      .map((name) => `workflow "${name}"`),
  ];

  const failed = facts.checks
    .filter((check) => check.outcome === "failed")
    .map((check) => check.name);

  const problems = [
    ...(facts.open ? [] : ["it is not open"]),
    ...(facts.isDraft ? ["it is still a draft"] : []),
    ...(facts.conflicts
      ? ["it conflicts with its base branch, so GitHub runs no CI on it: merge the base branch in"]
      : []),
    ...(lacksOutcome(facts.body)
      ? [
          'its body closes an issue but has no "## Outcome" section: the issue\'s case, what that learner gets once it\'s fixed and what this branch produced on that case (zoonk-address-issue, "Check it on the case")',
        ]
      : []),
    ...(facts.unresolvedThreads > 0
      ? [`${facts.unresolvedThreads} review thread(s) are unresolved`]
      : []),
  ];

  return { failed, problems, running };
}

export function summarize(names: string[]): string {
  const shown = names
    .slice(0, SHOWN_NAMES)
    .map((name) => name.replaceAll(/\p{Cc}/gu, " ").slice(0, NAME_LENGTH))
    .join(", ");

  return names.length > SHOWN_NAMES ? `${shown} and ${names.length - SHOWN_NAMES} more` : shown;
}

function report(facts: PrFacts): { done: boolean; lines: string[] } {
  const { failed, problems, running } = prProgress(facts);
  const head = facts.headSha.slice(0, 10);
  const done = failed.length === 0 && problems.length === 0 && running.length === 0;

  if (done) {
    return {
      done,
      lines: [
        `PR #${facts.number} is done on ${head}: every check finished without a failure, no AI reviewer is still working and every review thread is resolved. Answer any review left as a plain PR comment, then unwatch it and hand it back.`,
      ],
    };
  }

  return {
    done,
    lines: [
      `PR #${facts.number} isn't done on ${head}.`,
      ...(running.length > 0 ? [`Still running: ${summarize(running)}.`] : []),
      ...(failed.length > 0 ? [`Failed: ${failed.join(", ")}.`] : []),
      ...problems.map((problem) => `Also, ${problem}.`),
      ...(running.length > 0
        ? [
            "Keep the PR watched (T3 Code's `watch_pull_request`) and end your turn; run this again on the next wake.",
          ]
        : []),
    ],
  };
}

if (import.meta.main) {
  const { done, lines } = report(await readPrFacts(process.argv[2]));
  process.stdout.write(`${lines.join("\n")}\n`);
  process.exitCode = done ? 0 : 1;
}
