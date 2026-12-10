import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { type BlogPreview, readBlogPreviewFacts, workflowRunSchema } from "./blog-preview.mts";

const statusContextSchema = z.object({ context: z.string(), state: z.string() });

const checkSchema = z.union([
  statusContextSchema,
  z.object({
    conclusion: z.string().nullable(),
    name: z.string(),
    startedAt: z.string().nullable().optional(),
    status: z.string(),
    workflowName: z.string().nullable(),
  }),
]);

type RollupCheck = z.infer<typeof checkSchema>;

const prSchema = z.object({
  baseRefName: z.string(),
  body: z.string(),
  closingIssuesReferences: z.array(z.object({ number: z.number() })),
  createdAt: z.string(),
  headRefName: z.string(),
  headRefOid: z.string(),
  isDraft: z.boolean(),
  mergeable: z.string(),
  number: z.number(),
  state: z.string(),
  statusCheckRollup: z.array(checkSchema),
  title: z.string(),
  url: z.string(),
});

type Check = { name: string; outcome: "failed" | "passed" | "running"; workflow?: string };

export type PrFacts = {
  baseRef: string;
  blogPosts: string[];
  blogPreview: BlogPreview;
  body: string;
  changedPaths: string[];
  checks: Check[];
  closesIssues: boolean;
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
  runningWorkflows: string[];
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

type CheckRun = Exclude<RollupCheck, { context: string }>;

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

const execFileAsync = promisify(execFile);

const codexStateSchema = z.record(z.string(), z.object({ status: z.string() }));

const CODEX_WORKING = new Set(["in_progress", "pending", "queued", "running"]);

const CODEX_LOGIN = "chatgpt-codex-connector[bot]";

const CODEX_STATE = /codex-review-state:v1 (?<state>\{.*?\}) -->/u;

const CODEX_REQUEST = /(?:^|\s)@codex\s+(?:security\s+)?review\b/iu;

const issueCommentSchema = z.object({
  body: z.string(),
  createdAt: z.string(),
  login: z.string(),
  updatedAt: z.string(),
});

export type IssueComment = z.infer<typeof issueCommentSchema>;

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

export async function gh(args: string[], options?: { maxBuffer?: number }): Promise<string> {
  const { stdout } = await execFileAsync("gh", args, { encoding: "utf8", ...options });
  return stdout;
}

export function repositoryOf(url: string): string {
  return new URL(url).pathname.split("/").slice(1, 3).join("/");
}

function unresolvedThreadsQuery(repository: string, number: number): string[] {
  const [owner, name] = repository.split("/");

  return [
    "api",
    "graphql",
    "-F",
    `number=${number}`,
    "-F",
    `owner=${owner}`,
    "-F",
    `name=${name}`,
    "-f",
    "query=query($owner: String!, $name: String!, $number: Int!, $endCursor: String) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { reviewThreads(first: 100, after: $endCursor) { nodes { isResolved } pageInfo { hasNextPage endCursor } } } } }",
    "--paginate",
    "--jq",
    "[.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not)] | length",
  ];
}

/** `pr` is a number or URL; without one, the current branch's PR. */
export async function readPrFacts(pr?: string): Promise<PrFacts> {
  const view = prSchema.parse(
    JSON.parse(
      await gh([
        "pr",
        "view",
        ...(pr ? [pr] : []),
        "--json",
        "baseRefName,body,closingIssuesReferences,createdAt,headRefName,headRefOid,isDraft,mergeable,number,state,statusCheckRollup,title,url",
      ]),
    ),
  );

  const repository = repositoryOf(view.url);
  const issue = `repos/${repository}/issues/${view.number}`;

  const [
    requiredOutput,
    runsOutput,
    readyOutput,
    commentsOutput,
    reactionsOutput,
    threadsOutput,
    filesOutput,
  ] = await Promise.all([
    gh([
      "api",
      `repos/${repository}/rules/branches/${view.baseRefName}`,
      "--jq",
      '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context]',
    ]),
    gh([
      "run",
      "list",
      "--repo",
      repository,
      "--commit",
      view.headRefOid,
      "--json",
      "conclusion,createdAt,databaseId,event,name,status",
      "--limit",
      "100",
    ]),
    gh([
      "api",
      `${issue}/timeline`,
      "--paginate",
      "--jq",
      '.[] | select(.event == "ready_for_review") | .created_at',
    ]),
    gh([
      "api",
      `${issue}/comments`,
      "--paginate",
      "--jq",
      `.[] | select((.user.login == "${CODEX_LOGIN}" and (.body | contains("codex-review-state:v1"))) or (.body | test("@codex\\\\s+(security\\\\s+)?review"; "i"))) | {body, createdAt: .created_at, login: .user.login, updatedAt: .updated_at}`,
    ]),
    gh(["api", `${issue}/reactions`]),
    gh(unresolvedThreadsQuery(repository, view.number)),
    gh([
      "api",
      `repos/${repository}/pulls/${view.number}/files`,
      "--paginate",
      "--jq",
      ".[] | {path: .filename, status}",
    ]),
  ]);

  const requiredChecks = z.array(z.string()).parse(JSON.parse(requiredOutput));

  const runs = z.array(workflowRunSchema).parse(JSON.parse(runsOutput));

  const { blogPosts, blogPreview } = await readBlogPreviewFacts({
    filesOutput,
    gh,
    repository,
    runs,
  });

  const changedPaths = filesOutput
    .split("\n")
    .filter(Boolean)
    .map((line) => z.object({ path: z.string() }).parse(JSON.parse(line)).path);

  const comments = commentsOutput
    .split("\n")
    .filter(Boolean)
    .map((line) => issueCommentSchema.parse(JSON.parse(line)));

  const readyTimes = readyOutput.split("\n").filter(Boolean);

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

  const reactions = z
    .array(z.object({ content: z.string(), user: z.object({ login: z.string() }) }))
    .parse(JSON.parse(reactionsOutput));

  const unresolvedThreads = threadsOutput
    .split("\n")
    .filter(Boolean)
    .reduce((total, page) => total + z.number().parse(JSON.parse(page)), 0);

  const reviewersWorking =
    codex.working ||
    reactions.some((reaction) => reaction.content === "eyes" && reaction.user.login === CODEX_LOGIN)
      ? ["Codex"]
      : [];

  const checks = latestChecks(view.statusCheckRollup).map((check) => checkOutcome(check));

  return {
    baseRef: view.baseRefName,
    blogPosts,
    blogPreview,
    body: view.body,
    changedPaths,
    checks,
    closesIssues: view.closingIssuesReferences.length > 0,
    conflicts: view.mergeable === "CONFLICTING",
    headRef: view.headRefName,
    headSha: view.headRefOid,
    isDraft: view.isDraft,
    number: view.number,
    open: view.state === "OPEN",
    readyAt: readyTimes.toSorted().at(-1) ?? view.createdAt,
    requiredChecks,
    reviewersNotStarted: codex.started || reviewersWorking.length > 0 ? [] : ["Codex"],
    reviewersWorking,
    runningWorkflows: runs.filter((run) => run.status !== "completed").map((run) => run.name),
    secondsSinceReviewRequested: Math.round((Date.now() - codexRequested) / 1000),
    title: view.title,
    unresolvedThreads,
    url: view.url,
  };
}
