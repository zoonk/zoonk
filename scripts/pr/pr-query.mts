import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export async function gh(args: string[], options?: { maxBuffer?: number }): Promise<string> {
  const { stdout } = await execFileAsync("gh", args, { encoding: "utf8", ...options });
  return stdout;
}

const PAGE_INFO = "pageInfo { endCursor hasNextPage }";

// Everything about a PR but its files, in one request. A list that can run past 100 has a cursor of its own.
const PR_QUERY = `query($owner: String!, $name: String!, $number: Int!, $comments: String, $threads: String, $checks: String, $suites: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      baseRefName body changedFiles createdAt headRefName headRefOid isDraft mergeable number state title url
      baseRef { rules(first: 100) { nodes { parameters { ... on RequiredStatusChecksParameters { requiredStatusChecks { context } } } } } }
      timelineItems(last: 100, itemTypes: [READY_FOR_REVIEW_EVENT]) { nodes { ... on ReadyForReviewEvent { createdAt } } }
      reactions(last: 100, content: EYES) { nodes { content user { login } } }
      comments(first: 100, after: $comments) { nodes { author { kind: __typename login } body createdAt updatedAt } ${PAGE_INFO} }
      reviewThreads(first: 100, after: $threads) { nodes { isResolved } ${PAGE_INFO} }
      commits(last: 1) { nodes { commit {
        statusCheckRollup { contexts(first: 100, after: $checks) { nodes {
          ... on StatusContext { context state }
          ... on CheckRun { conclusion name startedAt status checkSuite { workflowRun { workflow { name } } } }
        } ${PAGE_INFO} } }
        checkSuites(first: 100, after: $suites) { nodes { conclusion status workflowRun { createdAt databaseId event workflow { name } } } ${PAGE_INFO} }
      } } }
    }
  }
}`;

const pageInfo = z.object({ endCursor: z.string().nullable(), hasNextPage: z.boolean() });

const workflowSchema = z.object({ name: z.string() });
const checkWorkflowSchema = z.object({ workflow: workflowSchema }).nullable();
const checkSuiteSchema = z.object({ workflowRun: checkWorkflowSchema }).nullable();

const checkRunSchema = z.object({
  checkSuite: checkSuiteSchema,
  conclusion: z.string().nullable(),
  name: z.string(),
  startedAt: z.string().nullable(),
  status: z.string(),
});

const statusContextSchema = z.object({ context: z.string(), state: z.string() });
const checksSchema = z.array(z.union([statusContextSchema, checkRunSchema]));

const suiteRunSchema = z.object({
  createdAt: z.string(),
  databaseId: z.number(),
  event: z.string(),
  workflow: workflowSchema,
});

const suiteSchema = z.object({
  conclusion: z.string().nullable(),
  status: z.string(),
  workflowRun: suiteRunSchema.nullable(),
});

const commentSchema = z.object({
  author: z.object({ kind: z.string(), login: z.string() }).nullable(),
  body: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const requiredCheckSchema = z.object({ context: z.string() });

const ruleSchema = z.object({
  parameters: z
    .object({ requiredStatusChecks: z.array(requiredCheckSchema).optional() })
    .nullable(),
});

const rulesSchema = z.object({ nodes: z.array(ruleSchema) });
const threadSchema = z.object({ isResolved: z.boolean() });
const readySchema = z.object({ createdAt: z.string() });
const userSchema = z.object({ login: z.string() });
const reactionSchema = z.object({ content: z.string(), user: userSchema.nullable() });
const contextsSchema = z.object({ nodes: checksSchema, pageInfo });

const commitSchema = z.object({
  checkSuites: z.object({ nodes: z.array(suiteSchema), pageInfo }),
  statusCheckRollup: z.object({ contexts: contextsSchema }).nullable(),
});

const headSchema = z.object({ commit: commitSchema });

const prSchema = z.object({
  baseRef: z.object({ rules: rulesSchema }).nullable(),
  baseRefName: z.string(),
  body: z.string(),
  changedFiles: z.number(),
  comments: z.object({ nodes: z.array(commentSchema), pageInfo }),
  commits: z.object({ nodes: z.array(headSchema) }),
  createdAt: z.string(),
  headRefName: z.string(),
  headRefOid: z.string(),
  isDraft: z.boolean(),
  mergeable: z.string(),
  number: z.number(),
  reactions: z.object({ nodes: z.array(reactionSchema) }),
  reviewThreads: z.object({ nodes: z.array(threadSchema), pageInfo }),
  state: z.string(),
  timelineItems: z.object({ nodes: z.array(readySchema) }),
  title: z.string(),
  url: z.string(),
});

type PrPage = z.infer<typeof prSchema>;

function listsOf(page: PrPage) {
  const commit = page.commits.nodes[0]?.commit;

  return {
    checks: commit?.statusCheckRollup?.contexts,
    comments: page.comments,
    suites: commit?.checkSuites,
    threads: page.reviewThreads,
  };
}

/** The PR's pages, one for nearly every PR: another only while one of its lists goes on. */
async function readPages(
  target: { name: string; number: string; owner: string },
  cursors: Record<string, string> = {},
): Promise<[PrPage, ...PrPage[]]> {
  const output = await gh([
    "api",
    "graphql",
    ...Object.entries(target).flatMap(([key, value]) => ["-F", `${key}=${value}`]),
    ...Object.entries(cursors).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
    "-f",
    `query=${PR_QUERY}`,
    "--jq",
    ".data.repository.pullRequest",
  ]);

  const page = prSchema.parse(JSON.parse(output));
  const lists = Object.entries(listsOf(page));

  if (!lists.some(([, list]) => list?.pageInfo.hasNextPage)) {
    return [page];
  }

  // A finished list keeps its last cursor, so it comes back empty instead of starting over.
  const next = Object.fromEntries(
    lists.flatMap(([key, list]) => {
      const cursor = list?.pageInfo.endCursor ?? cursors[key];
      return cursor ? [[key, cursor]] : [];
    }),
  );

  return [page, ...(await readPages(target, next))];
}

async function findPr(pr?: string): Promise<{ name: string; number: string; owner: string }> {
  if (pr && /^\d+$/u.test(pr)) {
    // `gh api` fills these in from the checkout's repository.
    return { name: "{repo}", number: pr, owner: "{owner}" };
  }

  const url = pr?.startsWith("https://")
    ? pr
    : await gh(["pr", "view", ...(pr ? [pr] : []), "--json", "url", "--jq", ".url"]);

  const [owner = "", name = "", , number = ""] = new URL(url.trim()).pathname.split("/").slice(1);
  return { name, number, owner };
}

/** A PR and the whole of each of its lists. `pr` is a number or URL; without one, the current branch's PR. */
export async function readPr(pr?: string) {
  const pages = await readPages(await findPr(pr));
  const lists = pages.map((page) => listsOf(page));

  return {
    checks: lists.flatMap((list) => list.checks?.nodes ?? []),
    comments: lists.flatMap((list) => list.comments.nodes),
    suites: lists.flatMap((list) => list.suites?.nodes ?? []),
    threads: lists.flatMap((list) => list.threads.nodes),
    view: pages[0],
  };
}
