import { expect, test } from "vitest";
import { type PrFacts } from "./pr-facts.mts";
import { namesReleaseTrigger, opensWithOutcome, prProgress, reviewGrowthNote } from "./status.mts";

function facts(overrides: Partial<PrFacts> = {}): PrFacts {
  return {
    baseRef: "main",
    blogPosts: [],
    blogPreview: { status: "missing", url: null },
    body: "",
    changedPaths: [],
    checks: [
      { name: "code-quality", outcome: "passed", workflow: "Code Quality" },
      { name: "vitest", outcome: "passed", workflow: "Vitest" },
    ],
    closesIssues: false,
    conflicts: false,
    headRef: "cw/plan-order",
    headSha: "abc",
    isDraft: false,
    number: 1,
    open: true,
    readyAt: "2026-12-01T11:00:00Z",
    requiredChecks: ["code-quality", "vitest"],
    reviewersNotStarted: [],
    reviewersWorking: [],
    runningWorkflows: [],
    secondsSinceReviewRequested: 600,
    title: "fix(core): keep the plan in order",
    unresolvedThreads: 0,
    url: "https://github.com/zoonk/zoonk/pull/1",
    ...overrides,
  };
}

test("a PR whose checks passed and reviewers finished has nothing left", () => {
  expect(prProgress(facts())).toStrictEqual({ failed: [], problems: [], running: [] });
});

test("a required gate check that hasn't reported yet is still running, even when every reported check passed", () => {
  expect(
    prProgress(facts({ requiredChecks: ["code-quality", "vitest", "e2e-main"] })).running,
  ).toStrictEqual(["e2e-main (required, not reported yet)"]);
});

test("a check that isn't required still counts while it runs", () => {
  const progress = prProgress(
    facts({
      checks: [
        ...facts().checks,
        { name: "e2e (chromium 2/6)", outcome: "running", workflow: "E2E Tests (Main App)" },
      ],
    }),
  );

  expect(progress.running).toStrictEqual(["e2e (chromium 2/6)"]);
});

test("a workflow run with no job yet counts as running, and one with running jobs isn't named twice", () => {
  const progress = prProgress(
    facts({
      checks: [...facts().checks, { name: "e2e (build)", outcome: "running", workflow: "E2E" }],
      runningWorkflows: ["E2E", "Android App"],
    }),
  );

  expect(progress.running).toStrictEqual(["e2e (build)", 'workflow "Android App"']);
});

test("an AI reviewer still working keeps the PR running", () => {
  expect(prProgress(facts({ reviewersWorking: ["Codex"] })).running).toStrictEqual([
    "Codex review",
  ]);
});

test("failures, drafts, conflicts and unresolved threads are reported apart from running work", () => {
  const progress = prProgress(
    facts({
      checks: [{ name: "code-quality", outcome: "failed" }, ...facts().checks.slice(1)],
      conflicts: true,
      isDraft: true,
      unresolvedThreads: 2,
    }),
  );

  expect(progress.running).toStrictEqual([]);
  expect(progress.failed).toStrictEqual(["code-quality"]);
  expect(progress.problems).toHaveLength(3);
});

test("a commit nothing has reported on yet is still running, whatever the base branch requires", () => {
  expect(prProgress(facts({ checks: [], requiredChecks: [] })).running).toStrictEqual([
    "CI (nothing has reported on this commit yet)",
  ]);
});

test("a review asked for or pushed in the last few minutes is waited for until it starts, and not on a draft", () => {
  const justAsked = facts({ reviewersNotStarted: ["Codex"], secondsSinceReviewRequested: 20 });

  expect(prProgress(justAsked).running).toStrictEqual(["Codex review (not started yet)"]);

  expect(prProgress({ ...justAsked, secondsSinceReviewRequested: 900 }).running).toStrictEqual([]);

  expect(prProgress({ ...justAsked, isDraft: true }).running).toStrictEqual([]);
});

test("cubic counts only while its check on the head commit runs", () => {
  const reviewing = facts({
    checks: [
      ...facts().checks,
      { name: "cubic · AI code reviewer", outcome: "running", workflow: undefined },
    ],
  });

  expect(prProgress(reviewing).running).toStrictEqual(["cubic · AI code reviewer"]);
  expect(prProgress(facts()).running).toStrictEqual([]);
});

test("a PR that closes an issue isn't done until its body opens with the outcome on the issue's case", () => {
  const changes = "## What changes\n\nA check runs.";
  const outcome = "## Outcome\n\nTheir first lessons start where what they know ends.";

  expect(prProgress(facts({ body: changes, closesIssues: true })).problems).toHaveLength(1);

  expect(
    prProgress(facts({ body: `Fixes #12\n\n${outcome}\n\n${changes}`, closesIssues: true }))
      .problems,
  ).toStrictEqual([]);

  expect(prProgress(facts({ body: changes })).problems).toStrictEqual([]);
});

test("a title with no scope isn't done, and the problem says what to write", () => {
  expect(prProgress(facts({ title: "fix: keep the plan in order" })).problems).toStrictEqual([
    expect.stringContaining("Write it as `fix(<scope>): keep the plan in order`"),
  ]);
});

test("an Outcome section counts only as the body's first heading, with something in it", () => {
  const filled = "Fixes #3\n\n## Outcome\n\nThe chart shows the census figures.";

  expect(opensWithOutcome(filled)).toBe(true);
  expect(opensWithOutcome("## Outcome\n\n### Case\n\nA nurse new to one specialty.")).toBe(true);
  expect(opensWithOutcome("## Outcome\n\n## What changes\n\nA check runs.")).toBe(false);
  expect(opensWithOutcome("## Outcome\n\n<!-- to do -->\n\n## What changes")).toBe(false);
  expect(opensWithOutcome("## What changes\n\nA check.\n\n## Outcome\n\nLater.")).toBe(false);
  expect(opensWithOutcome("Example:\n\n```md\n## Outcome\n\nText\n```")).toBe(false);
});

test("a body with a step to run after deploy and no trigger isn't done", () => {
  const body =
    "## Release\n\n- **Right after deploy, run `pnpm zoonk staff word-exams`.** It translates exams for existing learners.";

  expect(namesReleaseTrigger(body)).toBe(false);
  expect(prProgress(facts({ body })).problems).toHaveLength(1);
});

test("work after a release passes once the body names its scheduled task or a standing trigger", () => {
  expect(
    namesReleaseTrigger(
      "## After release\n\nOnce released, scheduled-task:ea994af7-c122 starts a thread that runs `word-exams`.",
    ),
  ).toBe(true);

  expect(
    namesReleaseTrigger(
      "## After release\n\nThe standing trigger drops the view after this release (the schema mark).",
    ),
  ).toBe(true);
});

test("release words inside code, or a release build, don't count as work that waits", () => {
  expect(
    namesReleaseTrigger(
      "Android lint and release build pass.\n\n```prisma\n/// Required once released.\n```\n\nThe field keeps `/// Required once released.`",
    ),
  ).toBe(true);
});

test("something that happens after every release isn't work this PR owes", () => {
  expect(namesReleaseTrigger("| Cold start of ~4.5 s after every release | Medium |")).toBe(true);
});

test("a task id written as inline code still names the trigger", () => {
  expect(
    namesReleaseTrigger(
      "## After release\n\nOnce released, `scheduled-task:ea994af7-c122` starts the backfill.",
    ),
  ).toBe(true);
});

test("a branch half again as big as the one reviewers were shown gets a note, and small fixes or cuts don't", () => {
  expect(reviewGrowthNote({ atReady: 480, now: 5080 })).toContain("grew from 480 to 5080");
  expect(reviewGrowthNote({ atReady: 400, now: 600 })).not.toBeNull();
  expect(reviewGrowthNote({ atReady: 1200, now: 1450 })).toBeNull();
  expect(reviewGrowthNote({ atReady: 40, now: 190 })).toBeNull();
  expect(reviewGrowthNote({ atReady: 400, now: 100 })).toBeNull();
  expect(reviewGrowthNote(null)).toBeNull();
});

test("a PR that adds or edits a blog post isn't done without a fresh Vercel blog preview link", () => {
  const origin = "https://zoonk-blog-70jg3uyi6-zoonk.vercel.app";
  const postLink = `${origin}/2026/zoonk-2-8`;

  expect(
    prProgress(facts({ blogPosts: ["/2026/zoonk-2-8"], body: "Adds the 2.8 post." })).problems,
  ).toStrictEqual([expect.stringContaining("`pnpm preview`")]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: origin },
        body: `Blog home only: ${origin}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/zoonk-2-8.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: origin },
        body: `- Post: ${postLink}/`,
      }),
    ),
  ).toStrictEqual({ failed: [], problems: [], running: [] });

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: null },
        body: `- Post: ${postLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/couldn't be read.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8", "/2026/zoonk-2-7"],
        blogPreview: { status: "passed", url: origin },
        body: `- Post: ${postLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringContaining(`${origin}/2026/zoonk-2-7`)]);
});

test("stale, running and failed blog previews are reported with the right next step", () => {
  const oldLink = "https://zoonk-blog-old111-zoonk.vercel.app/2026/zoonk-2-8";
  const newOrigin = "https://zoonk-blog-new222-zoonk.vercel.app";

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "missing", url: null },
        body: `- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/earlier commit.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: newOrigin },
        body: `- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/new222.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "running", url: null },
        body: "Adds the 2.8 post.",
        runningWorkflows: ["PR Preview"],
      }),
    ),
  ).toStrictEqual({ failed: [], problems: [], running: ['workflow "PR Preview"'] });

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "failed", url: null },
        body: `- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/didn't succeed.*`pnpm preview`/u)]);
});
