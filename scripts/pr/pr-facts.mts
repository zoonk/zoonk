import { z } from "zod";
import { type WorkflowRun } from "./blog-preview.mts";
import { readPr } from "./pr-query.mts";

type StatusContext = { context: string; state: string };

type CheckRun = {
  conclusion: string | null;
  name: string;
  startedAt?: string | null;
  status: string;
  workflowName: string | null;
};

type RollupCheck = CheckRun | StatusContext;

type Check = { name: string; outcome: "failed" | "passed" | "running"; workflow?: string };

export type PrFacts = {
  baseRef: string;
  body: string;
  changedFiles: number;
  checks: Check[];
  conflicts: boolean;
  headRef: string;
  headSha: string;
  isDraft: boolean;
  number: number;
  open: boolean;
  readyAt: string;
  requiredChecks: string[];
  reviewersNotStarted: string[];
  reviewersWorking: string[];
  runs: WorkflowRun[];
  secondsSinceReviewRequested: number;
  title: string;
  unresolvedThreads: number;
  url: string;
};

const FAILED_CONCLUSIONS = new Set([
  "ACTION_REQUIRED",
  "CANCELLED",
  "FAILURE",
  "STARTUP_FAILURE",
  "TIMED_OUT",
]);

function statusOutcome(state: string): Check["outcome"] {
  if (state === "SUCCESS") {
    return "passed";
  }

  return state === "PENDING" || state === "EXPECTED" ? "running" : "failed";
}

/** A run that hasn't finished is the newest; a finished one is ordered by when it started. */
function startOf(run: CheckRun): string {
  return run.status === "COMPLETED" ? (run.startedAt ?? "") : "~";
}

/**
 * Each check's latest run, as GitHub's merge box shows it. A workflow that runs again on the same
 * commit (the PR title check runs on every title edit) leaves its earlier run in the rollup, where
 * an old failure or cancellation would otherwise still count against the commit.
 */
export function latestChecks(rollup: RollupCheck[]): RollupCheck[] {
  const runs = new Map<string, CheckRun>();

  for (const check of rollup) {
    if (!("context" in check)) {
      const key = `${check.workflowName}\n${check.name}`;
      const seen = runs.get(key);

      if (!seen || startOf(check) >= startOf(seen)) {
        runs.set(key, check);
      }
    }
  }

  return [...rollup.filter((check) => "context" in check), ...runs.values()];
}

function checkOutcome(check: RollupCheck): Check {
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

const codexStateSchema = z.record(z.string(), z.object({ status: z.string() }));

const CODEX_WORKING = new Set(["in_progress", "pending", "queued", "running"]);

const CODEX_LOGIN = "chatgpt-codex-connector[bot]";

const CODEX_STATE = /codex-review-state:v1 (?<state>\{.*?\}) -->/u;

const CODEX_REQUEST = /(?:^|\s)@codex\s+(?:security\s+)?review\b/iu;

export type IssueComment = { body: string; createdAt: string; login: string; updatedAt: string };

function jsonOrNull(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Codex reviews a PR when it's opened for review, marked ready or asked with "@codex review", and its settings decide whether it reviews a later push, so a push only opens a wait.
export function codexRequestedAt(input: {
  comments: IssueComment[];
  openedAt: string;
  pushedAt?: string;
  readyTimes: string[];
}): number {
  const requests = input.comments
    .filter((comment) => !comment.login.endsWith("[bot]") && CODEX_REQUEST.test(comment.body))
    .map((comment) => comment.createdAt);

  return Math.max(
    ...[input.openedAt, input.pushedAt, ...input.readyTimes, ...requests]
      .filter((time) => time !== undefined)
      .map((time) => Date.parse(time)),
  );
}

// Codex keeps one summary comment per PR and edits it as each review runs, whichever commit it reviews.
export function codexReviewOf(
  comments: IssueComment[],
  requestedAt: number,
): { started: boolean; working: boolean } {
  const summaries = comments.filter(
    (comment) => comment.login === CODEX_LOGIN && CODEX_STATE.test(comment.body),
  );

  const marker = summaries.at(-1)?.body.match(CODEX_STATE)?.groups?.state;
  const state = codexStateSchema.safeParse(marker ? jsonOrNull(marker) : null);

  return {
    started: summaries.some((comment) => Date.parse(comment.updatedAt) >= requestedAt),
    working:
      state.success && Object.values(state.data).some((review) => CODEX_WORKING.has(review.status)),
  };
}

export function repositoryOf(url: string): string {
  return new URL(url).pathname.split("/").slice(1, 3).join("/");
}

type PrData = Awaited<ReturnType<typeof readPr>>;

/** The runs of GitHub Actions on the head commit, worded as the rest of GitHub's API words them. */
function workflowRuns(suites: PrData["suites"]): WorkflowRun[] {
  return suites.flatMap(({ conclusion, status, workflowRun }) =>
    workflowRun
      ? [
          {
            conclusion: conclusion?.toLowerCase() ?? null,
            createdAt: workflowRun.createdAt,
            databaseId: workflowRun.databaseId,
            event: workflowRun.event,
            name: workflowRun.workflow.name,
            status: status.toLowerCase(),
          },
        ]
      : [],
  );
}

function rollupCheck(check: PrData["checks"][number]): RollupCheck {
  return "context" in check
    ? check
    : { ...check, workflowName: check.checkSuite?.workflowRun?.workflow.name ?? null };
}

/** GraphQL leaves out the `[bot]` that ends an app's login everywhere else. */
function issueComment({ author, ...comment }: PrData["comments"][number]): IssueComment {
  const login = author?.login ?? "";
  return { ...comment, login: author?.kind === "Bot" ? `${login}[bot]` : login };
}

/** `pr` is a number or URL; without one, the current branch's PR. */
export async function readPrFacts(pr?: string): Promise<PrFacts> {
  const { checks, comments: prComments, suites, threads, view } = await readPr(pr);
  const comments = prComments.map((comment) => issueComment(comment));
  const readyTimes = view.timelineItems.nodes.map((event) => event.createdAt);
  const runs = workflowRuns(suites);

  const codexRequested = codexRequestedAt({
    comments,
    openedAt: view.createdAt,
    pushedAt: runs
      .map((run) => run.createdAt)
      .toSorted()
      .at(0),
    readyTimes,
  });

  const codex = codexReviewOf(comments, codexRequested);

  const reviewersWorking =
    codex.working ||
    view.reactions.nodes.some(
      ({ content, user }) => content === "EYES" && user?.login === CODEX_LOGIN,
    )
      ? ["Codex"]
      : [];

  const requiredChecks =
    view.baseRef?.rules.nodes.flatMap((rule) => rule.parameters?.requiredStatusChecks ?? []) ?? [];

  return {
    baseRef: view.baseRefName,
    body: view.body,
    changedFiles: view.changedFiles,
    checks: latestChecks(checks.map((check) => rollupCheck(check))).map((check) =>
      checkOutcome(check),
    ),
    conflicts: view.mergeable === "CONFLICTING",
    headRef: view.headRefName,
    headSha: view.headRefOid,
    isDraft: view.isDraft,
    number: view.number,
    open: view.state === "OPEN",
    readyAt: readyTimes.toSorted().at(-1) ?? view.createdAt,
    requiredChecks: requiredChecks.map((check) => check.context),
    reviewersNotStarted: codex.started || reviewersWorking.length > 0 ? [] : ["Codex"],
    reviewersWorking,
    runs,
    secondsSinceReviewRequested: Math.round((Date.now() - codexRequested) / 1000),
    title: view.title,
    unresolvedThreads: threads.filter((thread) => !thread.isResolved).length,
    url: view.url,
  };
}
