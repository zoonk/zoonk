import { expect, test } from "vitest";
import { type PrFacts } from "./pr-facts.mts";
import {
  namesReleaseTrigger,
  opensWithProblem,
  prProgress,
  proseWords,
  reviewGrowthNote,
} from "./status.mts";

const PROBLEM = "## Problem\n\nA learner loses their place.";

function facts(overrides: Partial<PrFacts> = {}): PrFacts {
  return {
    baseRef: "main",
    blogPosts: [],
    blogPreview: { status: "missing", url: null },
    body: PROBLEM,
    changedPaths: [],
    checks: [
      { name: "code-quality", outcome: "passed", workflow: "Code Quality" },
      { name: "vitest", outcome: "passed", workflow: "Vitest" },
    ],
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

test("a PR isn't done until its body opens with the problem it solves", () => {
  const changes = "## Change\n\nA check runs.";
  const problem = "## Problem\n\nA nurse's first lessons repeat what she already knows.";

  expect(prProgress(facts({ body: changes })).problems).toHaveLength(1);

  expect(
    prProgress(facts({ body: `${problem}\n\nFixes #12\n\n${changes}` })).problems,
  ).toStrictEqual([]);
});

test("a body whose prose runs past a minute's read isn't done, and pictures and tables don't count", () => {
  const sentence = "The plan keeps every lesson the learner already finished in its place. ";
  const panel = `<details open>\n<summary>Today</summary>\n\n| | Before | After |\n| --- | --- | --- |\n| phone | ${"word ".repeat(300)} | ![After](a.png) |\n\n</details>`;
  const long = `## Problem\n\n${sentence.repeat(34)}`;
  const short = `## Problem\n\n${sentence.repeat(30)}\n\n${panel}\n\n\`\`\`ts\n${"code ".repeat(200)}\n\`\`\``;

  expect(proseWords(short)).toBe(361);
  expect(prProgress(facts({ body: short })).problems).toStrictEqual([]);

  expect(prProgress(facts({ body: long })).problems).toStrictEqual([
    expect.stringContaining("prose runs 409 words"),
  ]);
});

test("a title with no scope isn't done, and the problem says what to write", () => {
  expect(prProgress(facts({ title: "fix: keep the plan in order" })).problems).toStrictEqual([
    expect.stringContaining("Write it as `fix(<scope>): keep the plan in order`"),
  ]);
});

test("a Problem section counts only as the body's first heading, with something in it", () => {
  const filled = "Fixes #3\n\n## Problem\n\nThe chart shows the census figures.";

  expect(opensWithProblem(filled)).toBe(true);
  expect(opensWithProblem("## Problem\n\n### Case\n\nA nurse new to one specialty.")).toBe(true);
  expect(opensWithProblem("## Problem\n\n## What changes\n\nA check runs.")).toBe(false);
  expect(opensWithProblem("## Problem\n\nFixes #12\n\n## Change\n\nA check runs.")).toBe(false);
  expect(opensWithProblem("## Problem\n\n<!-- to do -->\n\n## What changes")).toBe(false);
  expect(opensWithProblem("## What changes\n\nA check.\n\n## Problem\n\nLater.")).toBe(false);
  expect(opensWithProblem("Example:\n\n```md\n## Problem\n\nText\n```")).toBe(false);
});

test("a body with a step to run after deploy and no trigger isn't done", () => {
  const body = `${PROBLEM}\n\n## Release\n\n- **Right after deploy, run \`pnpm zoonk staff word-exams\`.** It translates exams for existing learners.`;

  expect(namesReleaseTrigger(body)).toBe(false);
  expect(prProgress(facts({ body })).problems).toHaveLength(1);
});

test("a step to run after deploy written in a table still needs a trigger", () => {
  const body = `${PROBLEM}\n\n| When | Step |\n| --- | --- |\n| After deploy | Run the staff repair |`;

  expect(namesReleaseTrigger(body)).toBe(false);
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
    prProgress(facts({ blogPosts: ["/2026/zoonk-2-8"], body: `${PROBLEM}\n\nAdds the 2.8 post.` }))
      .problems,
  ).toStrictEqual([expect.stringContaining("`pnpm preview`")]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: origin },
        body: `${PROBLEM}

Blog home only: ${origin}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/zoonk-2-8.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: origin },
        body: `${PROBLEM}

- Post: ${postLink}/`,
      }),
    ),
  ).toStrictEqual({ failed: [], problems: [], running: [] });

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: null },
        body: `${PROBLEM}

- Post: ${postLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/couldn't be read.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8", "/2026/zoonk-2-7"],
        blogPreview: { status: "passed", url: origin },
        body: `${PROBLEM}

- Post: ${postLink}`,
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
        body: `${PROBLEM}

- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/earlier commit.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "passed", url: newOrigin },
        body: `${PROBLEM}

- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/new222.*`pnpm preview`/u)]);

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "running", url: null },
        body: `${PROBLEM}\n\nAdds the 2.8 post.`,
        runningWorkflows: ["PR Preview"],
      }),
    ),
  ).toStrictEqual({ failed: [], problems: [], running: ['workflow "PR Preview"'] });

  expect(
    prProgress(
      facts({
        blogPosts: ["/2026/zoonk-2-8"],
        blogPreview: { status: "failed", url: null },
        body: `${PROBLEM}

- Post: ${oldLink}`,
      }),
    ).problems,
  ).toStrictEqual([expect.stringMatching(/didn't succeed.*`pnpm preview`/u)]);
});
