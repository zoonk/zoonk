import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

const CODEX_LOGIN = "chatgpt-codex-connector";
const CODEX_STATE = /<!-- codex-review-state:v1 (?<state>\{.*?\}) -->/u;
const FAILED = new Set(["ACTION_REQUIRED", "CANCELLED", "FAILURE", "STARTUP_FAILURE", "TIMED_OUT"]);
const EXCERPT_LENGTH = 90;
const MAX_BUFFER = 16_777_216;

export type Check = { app: string; done: boolean; failed: boolean; name: string };
export type CodexReview = { commit: string; status: string };
export type Thread = { author: string; excerpt: string; url: string };

export type PullRequest = {
  checks: Check[];
  codexReviewing: boolean;
  codexReviews: CodexReview[];
  conflicting: boolean;
  draft: boolean;
  head: string;
  number: number;
  open: boolean;
  reviewSince: number;
  threads: Thread[];
  url: string;
};

const THREAD_FIELDS = `
  pageInfo { hasNextPage endCursor }
  nodes { isResolved comments(first: 1) { nodes { author { login } body url } } }`;

const FIELDS = `
  number url state isDraft mergeable createdAt
  timelineItems(last: 1, itemTypes: [READY_FOR_REVIEW_EVENT]) {
    nodes { ... on ReadyForReviewEvent { createdAt } }
  }
  reactionGroups { content reactors(first: 20) { nodes { ... on Bot { login } } } }
  comments(first: 100) { nodes { author { login } body } }
  reviewThreads(first: 100) { ${THREAD_FIELDS} }
  commits(last: 1) {
    nodes {
      commit {
        oid committedDate
        checkSuites(first: 50) { nodes { createdAt } }
        statusCheckRollup {
          contexts(first: 100) {
            nodes {
              __typename
              ... on CheckRun { name status conclusion checkSuite { app { slug } } }
              ... on StatusContext { context state }
            }
          }
        }
      }
    }
  }`;

const BY_NUMBER = `query($number: Int!) {
  repository(owner: "zoonk", name: "zoonk") { pullRequest(number: $number) { ${FIELDS} } }
}`;

const BY_BRANCH = `query($branch: String!) {
  repository(owner: "zoonk", name: "zoonk") {
    pullRequests(headRefName: $branch, states: [OPEN], first: 1) { nodes { ${FIELDS} } }
  }
}`;

const MORE_THREADS = `query($number: Int!, $after: String!) {
  repository(owner: "zoonk", name: "zoonk") {
    pullRequest(number: $number) { reviewThreads(first: 100, after: $after) { ${THREAD_FIELDS} } }
  }
}`;

/** Reads a field down a path of a parsed GraphQL response; anything missing reads as `undefined`. */
function at(value: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        typeof node === "object" && node !== null ? (Reflect.get(node, key) as unknown) : undefined,
      value,
    );
}

function text(value: unknown, path: string): string {
  const found = at(value, path);
  return typeof found === "string" ? found : "";
}

function list(value: unknown, path: string): unknown[] {
  const found = at(value, path);
  return Array.isArray(found) ? found : [];
}

function toCheck(context: unknown): Check {
  if (text(context, "__typename") === "StatusContext") {
    const state = text(context, "state");
    const done = state !== "PENDING" && state !== "EXPECTED";

    return {
      app: "status",
      done,
      failed: state === "FAILURE" || state === "ERROR",
      name: text(context, "context"),
    };
  }

  return {
    app: text(context, "checkSuite.app.slug"),
    done: text(context, "status") === "COMPLETED",
    failed: FAILED.has(text(context, "conclusion")),
    name: text(context, "name"),
  };
}

function parseJson(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch {
    return undefined;
  }
}

function toCodexReviews(node: unknown): CodexReview[] {
  const body = list(node, "comments.nodes")
    .filter((comment) => text(comment, "author.login") === CODEX_LOGIN)
    .map((comment) => text(comment, "body"))
    .find((candidate) => CODEX_STATE.test(candidate));

  const state = parseJson(CODEX_STATE.exec(body ?? "")?.groups?.state ?? "{}");

  const reviews: unknown[] =
    typeof state === "object" && state !== null ? Object.values(state) : [];

  return reviews.map((review) => ({
    commit: text(review, "commit_sha"),
    status: text(review, "status"),
  }));
}

function toThread(node: unknown): Thread | undefined {
  const [first] = list(node, "comments.nodes");

  if (at(node, "isResolved") !== false || !first) {
    return undefined;
  }

  const excerpt = text(first, "body")
    .replaceAll(/<!--[^]*?-->|<[^>]*>|!\[[^\]]*\]\([^)]*\)|[*`#]/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, EXCERPT_LENGTH);

  return { author: text(first, "author.login") || "someone", excerpt, url: text(first, "url") };
}

function earliest(dates: string[]): number | undefined {
  const times = dates.map((date) => Date.parse(date)).filter((time) => !Number.isNaN(time));
  return times.length > 0 ? Math.min(...times) : undefined;
}

function isCodexEyes(group: unknown): boolean {
  return (
    text(group, "content") === "EYES" &&
    list(group, "reactors.nodes").some((reactor) => text(reactor, "login") === CODEX_LOGIN)
  );
}

/** `threads` is every review thread, since a PR's first page holds only 100. */
export function toPullRequest(node: unknown, threads: unknown[]): PullRequest {
  const [commit] = list(node, "commits.nodes").map((entry) => at(entry, "commit"));

  const pushedAt =
    earliest(list(commit, "checkSuites.nodes").map((suite) => text(suite, "createdAt"))) ??
    Date.parse(text(commit, "committedDate") || text(node, "createdAt"));

  const [ready] = list(node, "timelineItems.nodes");
  const readyAt = Date.parse(text(ready, "createdAt") || text(node, "createdAt"));

  return {
    checks: list(commit, "statusCheckRollup.contexts.nodes").map((context) => toCheck(context)),
    codexReviewing: list(node, "reactionGroups").some((group) => isCodexEyes(group)),
    codexReviews: toCodexReviews(node),
    conflicting: text(node, "mergeable") === "CONFLICTING",
    draft: at(node, "isDraft") === true,
    head: text(commit, "oid"),
    number: Number(at(node, "number")),
    open: text(node, "state") === "OPEN",
    reviewSince: Math.max(pushedAt, readyAt),
    threads: threads.map((thread) => toThread(thread)).filter((thread) => thread !== undefined),
    url: text(node, "url"),
  };
}

async function graphql(query: string, variables: string[]): Promise<unknown> {
  const { stdout } = await run("gh", ["api", "graphql", "-f", `query=${query}`, ...variables], {
    maxBuffer: MAX_BUFFER,
  });

  return JSON.parse(stdout);
}

async function allThreads(number: number, page: unknown): Promise<unknown[]> {
  const cursor = text(page, "pageInfo.endCursor");

  if (at(page, "pageInfo.hasNextPage") !== true || !cursor) {
    return list(page, "nodes");
  }

  const response = await graphql(MORE_THREADS, ["-F", `number=${number}`, "-f", `after=${cursor}`]);
  const rest = await allThreads(number, at(response, "data.repository.pullRequest.reviewThreads"));
  return [...list(page, "nodes"), ...rest];
}

export type PullRequestRef = { branch: string } | { number: number };

/** The open PR for a branch, or the PR with that number; `undefined` when there's none. */
export async function readPullRequest(ref: PullRequestRef): Promise<PullRequest | undefined> {
  const node =
    "number" in ref
      ? at(await graphql(BY_NUMBER, ["-F", `number=${ref.number}`]), "data.repository.pullRequest")
      : list(
          await graphql(BY_BRANCH, ["-f", `branch=${ref.branch}`]),
          "data.repository.pullRequests.nodes",
        )[0];

  const number = at(node, "number");

  if (typeof number !== "number") {
    return undefined;
  }

  return toPullRequest(node, await allThreads(number, at(node, "reviewThreads")));
}
