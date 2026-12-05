import { describe, expect, it } from "vitest";
import { type Check, type PullRequest, toPullRequest } from "./hand-back-github.mts";
import { START_WINDOW_MS, judgeHandBack } from "./hand-back.mts";

const HEAD = "50bfdcf8a578c4cfc208ddb0271fc9e042944585";
const READY_AT = Date.parse("2026-12-05T09:52:56Z");

const ci: Check = { app: "github-actions", done: true, failed: false, name: "e2e-main" };

const cubicDone: Check = {
  app: "cubic-dev-ai",
  done: true,
  failed: false,
  name: "cubic · AI code reviewer",
};

function pullRequest(overrides: Partial<PullRequest> = {}): PullRequest {
  return {
    checks: [ci, cubicDone],
    codexReviewing: false,
    codexReviews: [{ commit: HEAD, status: "completed" }],
    conflicting: false,
    draft: false,
    head: HEAD,
    number: 3825,
    open: true,
    reviewSince: READY_AT,
    threads: [],
    url: "https://github.com/zoonk/zoonk/pull/3825",
    ...overrides,
  };
}

function judge(pr: PullRequest, { after = 1000, includeChecks = true } = {}) {
  return judgeHandBack({ includeChecks, now: READY_AT + after, pr });
}

describe(judgeHandBack, () => {
  it("waits for the reviewers that start on ready while every check already reads green", () => {
    const justReady = pullRequest({ checks: [ci], codexReviews: [] });

    expect(judge(justReady, { after: 7000 })).toStrictEqual({
      problems: [],
      waiting: ["cubic's review", "Codex's review"],
    });
  });

  it("waits while cubic's check runs or Codex reviews the head commit", () => {
    const running = pullRequest({
      checks: [ci, { ...cubicDone, done: false }],
      codexReviews: [
        { commit: HEAD, status: "completed" },
        { commit: HEAD, status: "running" },
      ],
    });

    expect(judge(running, { after: START_WINDOW_MS * 3 }).waiting).toStrictEqual([
      "cubic's review",
      "Codex's review",
    ]);

    expect(judge(pullRequest({ codexReviewing: true })).waiting).toStrictEqual(["Codex's review"]);
  });

  it("waits for Codex when it last reviewed an earlier commit, until the start window passes", () => {
    const pushed = pullRequest({ codexReviews: [{ commit: "earlier", status: "completed" }] });

    expect(judge(pushed).waiting).toStrictEqual(["Codex's review"]);
    expect(judge(pushed, { after: START_WINDOW_MS }).waiting).toStrictEqual([]);
  });

  it("lists every unresolved thread and failed check once the reviewers finish", () => {
    const reviewed = pullRequest({
      checks: [ci, cubicDone, { ...ci, failed: true, name: "vitest" }],
      threads: [
        {
          author: "cubic-dev-ai",
          excerpt: "P2: the tile label differs",
          url: "https://example.com/1",
        },
      ],
    });

    expect(judge(reviewed)).toStrictEqual({
      problems: [
        "check failed: vitest",
        'unresolved review thread from cubic-dev-ai: https://example.com/1 ("P2: the tile label differs")',
      ],
      waiting: [],
    });
  });

  it("passes a ready PR whose reviewers finished and whose threads are resolved", () => {
    expect(judge(pullRequest())).toStrictEqual({ problems: [], waiting: [] });
  });

  it("waits for running CI only when asked to", () => {
    const running = pullRequest({ checks: [{ ...ci, done: false }, cubicDone] });

    expect(judge(running).waiting).toStrictEqual(["CI (e2e-main)"]);
    expect(judge(running, { includeChecks: false }).waiting).toStrictEqual([]);
    const noCi = pullRequest({ checks: [] });

    expect(judge(noCi, { after: START_WINDOW_MS }).waiting).toStrictEqual([]);
  });

  it("has no reviewers to wait for on a draft, and says to mark it ready", () => {
    expect(judge(pullRequest({ checks: [ci], codexReviews: [], draft: true }))).toStrictEqual({
      problems: ["it's still a draft: mark it ready"],
      waiting: [],
    });
  });
});

describe(toPullRequest, () => {
  const codexBody = [
    "<!-- codex-pull-request-review-summary -->",
    `<!-- codex-review-state:v1 {"code_review":{"commit_sha":"${HEAD}","has_any_findings":false,"status":"completed"},"security_review":{"commit_sha":"${HEAD}","has_any_findings":null,"status":"running"}} -->`,
    "<details>Codex Review Summary</details>",
  ].join("\n");

  const cubicBody = [
    "<!-- cubic:v=16af421c -->",
    '<!-- metadata:{"confidence":7} -->',
    "P2: `phoneReady` looks up the **day tile** with a Today-screen string.",
  ].join("\n");

  const node = {
    comments: {
      nodes: [
        { author: { login: "vercel" }, body: "[vc]: #deploy" },
        { author: { login: "chatgpt-codex-connector" }, body: codexBody },
      ],
    },
    commits: {
      nodes: [
        {
          commit: {
            checkSuites: { nodes: [{ createdAt: "2026-12-05T09:43:55Z" }] },
            committedDate: "2026-12-05T09:43:51Z",
            oid: HEAD,
            statusCheckRollup: {
              contexts: {
                nodes: [
                  {
                    __typename: "CheckRun",
                    checkSuite: { app: { slug: "cubic-dev-ai" } },
                    conclusion: null,
                    name: "cubic · AI code reviewer",
                    status: "IN_PROGRESS",
                  },
                  {
                    __typename: "CheckRun",
                    checkSuite: { app: { slug: "github-actions" } },
                    conclusion: "TIMED_OUT",
                    name: "vitest",
                    status: "COMPLETED",
                  },
                  { __typename: "StatusContext", context: "deploy", state: "PENDING" },
                ],
              },
            },
          },
        },
      ],
    },
    createdAt: "2026-12-05T09:36:02Z",
    isDraft: false,
    mergeable: "MERGEABLE",
    number: 3825,
    reactionGroups: [
      { content: "THUMBS_UP", reactors: { nodes: [] } },
      { content: "EYES", reactors: { nodes: [{ login: "chatgpt-codex-connector" }] } },
    ],
    state: "OPEN",
    timelineItems: { nodes: [{ createdAt: "2026-12-05T09:52:56Z" }] },
    url: "https://github.com/zoonk/zoonk/pull/3825",
  };

  const threads = [
    {
      comments: { nodes: [{ author: { login: "cubic-dev-ai" }, body: cubicBody, url: "u1" }] },
      isResolved: false,
    },
    {
      comments: { nodes: [{ author: { login: "cubic-dev-ai" }, body: "Fixed", url: "u2" }] },
      isResolved: true,
    },
  ];

  it("reads the reviewers' progress, the checks and the unresolved threads from GitHub's answer", () => {
    expect(toPullRequest(node, threads)).toStrictEqual({
      checks: [
        { app: "cubic-dev-ai", done: false, failed: false, name: "cubic · AI code reviewer" },
        { app: "github-actions", done: true, failed: true, name: "vitest" },
        { app: "status", done: false, failed: false, name: "deploy" },
      ],
      codexReviewing: true,
      codexReviews: [
        { commit: HEAD, status: "completed" },
        { commit: HEAD, status: "running" },
      ],
      conflicting: false,
      draft: false,
      head: HEAD,
      number: 3825,
      open: true,
      reviewSince: READY_AT,
      threads: [
        {
          author: "cubic-dev-ai",
          excerpt: "P2: phoneReady looks up the day tile with a Today-screen string.",
          url: "u1",
        },
      ],
      url: "https://github.com/zoonk/zoonk/pull/3825",
    });
  });

  it("starts the review window at the latest push when it came after marking ready", () => {
    const pushedLater = {
      ...node,
      commits: {
        nodes: [
          {
            commit: {
              ...node.commits.nodes[0]?.commit,
              checkSuites: { nodes: [{ createdAt: "2026-12-05T10:05:00Z" }] },
            },
          },
        ],
      },
    };

    expect(toPullRequest(pushedLater, []).reviewSince).toBe(Date.parse("2026-12-05T10:05:00Z"));
  });
});
