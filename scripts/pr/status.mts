import { execFileSync } from "node:child_process";
import { z } from "zod";

const statusContextSchema = z.object({ context: z.string(), state: z.string() });

const checkSchema = z.union([
  statusContextSchema,
  z.object({
    conclusion: z.string().nullable(),
    name: z.string(),
    status: z.string(),
    workflowName: z.string().nullable(),
  }),
]);

const prSchema = z.object({
  baseRefName: z.string(),
  headRefOid: z.string(),
  isDraft: z.boolean(),
  mergeable: z.string(),
  number: z.number(),
  state: z.string(),
  statusCheckRollup: z.array(checkSchema),
  url: z.string(),
});

type Check = { name: string; outcome: "failed" | "passed" | "running"; workflow?: string };

export type PrFacts = {
  checks: Check[];
  conflicts: boolean;
  headSha: string;
  isDraft: boolean;
  number: number;
  open: boolean;
  requiredChecks: string[];
  reviewersWorking: string[];
  runningWorkflows: string[];
  unresolvedThreads: number;
  url: string;
};

export type PrProgress = { failed: string[]; problems: string[]; running: string[] };

const FAILED_CONCLUSIONS = new Set([
  "ACTION_REQUIRED",
  "CANCELLED",
  "FAILURE",
  "STARTUP_FAILURE",
  "TIMED_OUT",
]);

const SHOWN_NAMES = 8;
const NAME_LENGTH = 80;

function statusOutcome(state: string): Check["outcome"] {
  if (state === "SUCCESS") {
    return "passed";
  }

  return state === "PENDING" || state === "EXPECTED" ? "running" : "failed";
}

function checkOutcome(check: z.infer<typeof checkSchema>): Check {
  if ("context" in check) {
    return { name: check.context, outcome: statusOutcome(check.state) };
  }

  const workflow = check.workflowName ?? undefined;

  if (check.status !== "COMPLETED") {
    return { name: check.name, outcome: "running", workflow };
  }

  return {
    name: check.name,
    outcome: FAILED_CONCLUSIONS.has(check.conclusion ?? "") ? "failed" : "passed",
    workflow,
  };
}

export function prProgress(facts: PrFacts): PrProgress {
  const reported = new Set(facts.checks.map((check) => check.name));
  const runningChecks = facts.checks.filter((check) => check.outcome === "running");
  const workflowsWithRunningChecks = new Set(runningChecks.map((check) => check.workflow));

  const running = [
    ...facts.requiredChecks
      .filter((name) => !reported.has(name))
      .map((name) => `${name} (required, not reported yet)`),
    ...facts.reviewersWorking.map((reviewer) => `${reviewer} review`),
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
    ...(facts.unresolvedThreads > 0
      ? [`${facts.unresolvedThreads} review thread(s) are unresolved`]
      : []),
  ];

  return { failed, problems, running };
}

function gh(args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function repositoryOf(url: string): string {
  return new URL(url).pathname.split("/").slice(1, 3).join("/");
}

/** `pr` is a number or URL; without one, the current branch's PR. */
export function readPrFacts(pr?: string): PrFacts {
  const view = prSchema.parse(
    JSON.parse(
      gh([
        "pr",
        "view",
        ...(pr ? [pr] : []),
        "--json",
        "baseRefName,headRefOid,isDraft,mergeable,number,state,statusCheckRollup,url",
      ]),
    ),
  );

  const repository = repositoryOf(view.url);

  const requiredChecks = z
    .array(z.string())
    .parse(
      JSON.parse(
        gh([
          "api",
          `repos/${repository}/rules/branches/${view.baseRefName}`,
          "--jq",
          '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context]',
        ]),
      ),
    );

  const runningWorkflows = z
    .array(z.object({ name: z.string(), status: z.string() }))
    .parse(
      JSON.parse(
        gh([
          "run",
          "list",
          "--repo",
          repository,
          "--commit",
          view.headRefOid,
          "--json",
          "name,status",
          "--limit",
          "100",
        ]),
      ),
    )
    .filter((run) => run.status !== "completed")
    .map((run) => run.name);

  const reactions = z
    .array(z.object({ content: z.string(), user: z.object({ login: z.string() }) }))
    .parse(JSON.parse(gh(["api", `repos/${repository}/issues/${view.number}/reactions`])));

  const unresolvedThreads = z
    .number()
    .parse(
      JSON.parse(
        gh([
          "api",
          "graphql",
          "-F",
          `number=${view.number}`,
          "-F",
          `owner=${repository.split("/")[0]}`,
          "-F",
          `name=${repository.split("/")[1]}`,
          "-f",
          "query=query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { reviewThreads(first: 100) { nodes { isResolved } } } } }",
          "--jq",
          "[.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not)] | length",
        ]),
      ),
    );

  const reviewersWorking = reactions.some(
    (reaction) => reaction.content === "eyes" && reaction.user.login.startsWith("chatgpt-codex"),
  )
    ? ["Codex"]
    : [];

  return {
    checks: view.statusCheckRollup.map((check) => checkOutcome(check)),
    conflicts: view.mergeable === "CONFLICTING",
    headSha: view.headRefOid,
    isDraft: view.isDraft,
    number: view.number,
    open: view.state === "OPEN",
    requiredChecks,
    reviewersWorking,
    runningWorkflows,
    unresolvedThreads,
    url: view.url,
  };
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
  const { done, lines } = report(readPrFacts(process.argv[2]));
  process.stdout.write(`${lines.join("\n")}\n`);
  process.exitCode = done ? 0 : 1;
}
