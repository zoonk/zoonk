import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  type ChangedFile,
  auditDiff,
  auditTestWeight,
  parseDiff,
  renderAudit,
} from "./diff-audit.mts";

/** Built at runtime, so this file never holds a credential the audit would flag. */
const LIVE_KEY = ["sk", "live", "4eC39HqLyjWDarjtT1zdp7dc"].join("_");

function file(path: string, lines: string[], created = false): ChangedFile {
  return {
    added: lines.map((text, index) => ({ line: index + 1, text })),
    created,
    path,
    removed: [],
  };
}

function names(files: ChangedFile[], client: string[] = []) {
  return auditDiff(files, (path) => client.includes(path)).map(
    (flag) => `${flag.rule.name} ${flag.lines.join(",")}`,
  );
}

function weekCopies(path: string, lines: string[]) {
  return auditDiff([file(path, lines)], () => false)
    .filter((flag) => flag.rule.name === "Days in a week defined again" && flag.rule.blocks)
    .flatMap((flag) => flag.lines);
}

describe("weighing a change's tests", () => {
  it("blocks a branch whose tests pass half its source until a commit says why", () => {
    const lines = Array.from({ length: 200 }, () => "const a = 1;");

    const files = [
      file("packages/core/src/a.ts", lines),
      file("packages/core/src/a.test.ts", lines),
    ];

    const blocks = (isBranch: boolean, reason = "") =>
      auditTestWeight(files, { isBranch, reason }).map(({ rule }) => rule.blocks);

    assert.deepEqual(
      [blocks(true), blocks(false), blocks(true, "Two charges and a refund.")],
      [[true], [false], []],
    );
  });
});

describe("reading a diff", () => {
  it("numbers each added line, keeps removed ones and marks new files", () => {
    const diff = [
      "diff --git a/apps/main/src/a.tsx b/apps/main/src/a.tsx",
      "--- a/apps/main/src/a.tsx",
      "+++ b/apps/main/src/a.tsx",
      "@@ -10 +11,2 @@ export function A() {",
      "--- a removed line that starts with two minus signs",
      "+  useEffect(() => {",
      "+++ an added line that starts with two plus signs",
      "diff --git a/apps/main/src/b/route.ts b/apps/main/src/b/route.ts",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/apps/main/src/b/route.ts",
      "@@ -0,0 +1 @@",
      "+export async function GET() {}",
    ].join("\n");

    assert.deepEqual(parseDiff(diff), [
      {
        added: [
          { line: 11, text: "  useEffect(() => {" },
          { line: 12, text: "++ an added line that starts with two plus signs" },
        ],
        created: false,
        path: "apps/main/src/a.tsx",
        removed: ["-- a removed line that starts with two minus signs"],
      },
      {
        added: [{ line: 1, text: "export async function GET() {}" }],
        created: true,
        path: "apps/main/src/b/route.ts",
        removed: [],
      },
    ]);
  });
});

describe("words a change puts on a screen", () => {
  it("asks about them on every platform, and not in tests", () => {
    assert.deepEqual(
      names([
        file("packages/learn/src/shell/level-link.tsx", ["<span>{colorName(level.color)}</span>"]),
        file("apps/apple/Zoonk/Navigation/ShellToolbar.swift", ["Text(belt.shortTitle)"]),
        file("apps/android/core/ui/src/main/kotlin/Belt.kt", ["Text(stringResource(belt.label))"]),
        file("apps/apple/ZoonkTests/ShellTests.swift", ['Text("Yellow")']),
        file("apps/android/core/ui/src/test/kotlin/BeltTest.kt", ['Text("Yellow")']),
      ]),
      ["Words on a screen 1", "Words on a screen 1", "Words on a screen 1"],
    );
  });
});

function lineQuestions(path: string, added: string[]) {
  return names([file(path, added)]).filter((name) => name.startsWith("A line on a screen"));
}

describe("lines a change draws on a screen", () => {
  it("asks what each separates on every platform, and not about a border's color or its removal", () => {
    assert.deepEqual(
      [
        ...lineQuestions("packages/player/src/activities/w.tsx", [
          '<div className="flex flex-col gap-2 border-y py-3">',
          '<ul className="divide-y">',
          '<p className="border-destructive border-transparent border-0 text-sm">',
        ]),
        ...lineQuestions("apps/apple/Zoonk/Features/W.swift", ["Divider()", "Text(title)"]),
        ...lineQuestions("apps/android/core/lesson/src/main/kotlin/W.kt", ["HorizontalDivider()"]),
      ],
      ["A line on a screen 1,2", "A line on a screen 1", "A line on a screen 1"],
    );
  });
});

describe("files that never belong in a commit", () => {
  it("blocks edits to an external skill unless a skills update rewrites the lock", () => {
    const edit = file(".agents/skills/workflow/SKILL.md", ["- a lesson learned here"]);
    const own = file(".agents/skills/verify/SKILL.md", ["- our own rule"]);

    assert.deepEqual(names([edit, own]), ["External skill edited 1"]);
    assert.deepEqual(names([edit, file("skills-lock.json", ['"computedHash": "x"'])]), []);
  });

  it("blocks task notes and new top-level entries, and leaves product files alone", () => {
    assert.deepEqual(
      names([
        file("STATUS.md", ["done"], true),
        file("apps/main/HANDOFF-lane-2.md", ["next"], true),
        file("notes/plan.txt", ["a"], true),
        file("packages/core/src/library/sources/_test-fixtures/release.md", ["x"], true),
        file("scripts/dev/stop.mts", ["export {};"], true),
        file("README.md", ["x"], false),
      ]),
      ["Task notes ", "New top-level entry ", "Task notes ", "New top-level entry "],
    );
  });
});

describe("questioning a diff", () => {
  it("asks about effects, and about browser fetches only in client files", () => {
    const lines = ['"use client";', "useEffect(() => {", "  fetch(`/api/goals`).then(setGoals);"];

    assert.deepEqual(names([file("apps/main/src/goals.tsx", lines)], ["apps/main/src/goals.tsx"]), [
      "Client component 1",
      "Effect 2",
      "Data fetched in the browser 3",
    ]);

    assert.ok(
      !names([file("apps/main/src/goals.tsx", lines)]).includes("Data fetched in the browser 3"),
    );
  });

  it("blocks another days-in-a-week constant under any name, and keeps product windows", () => {
    const copies = [
      "const WEEK_DAYS = 7;",
      "export const CALENDAR_DAYS_PER_WEEK = 7;",
      "const SCORE_WEEKDAY_COUNT = 7;",
      "const daysInWeek: number = 7;",
      "private const val DAYS_IN_A_WEEK = 7",
      "  static let daysPerWeek = 7",
      "const DAYS_A_WEEK = 7;",
      "const WEEK_IN_DAYS = 7;",
      "const WEEK_DAY_COUNT = 7;",
      "const NUM_WEEKDAYS = 7;",
      "const ONE_WEEK = 7;",
      "private const val DAYS_PER_WEEK = 7L",
      "  static readonly DAYS_PER_WEEK = 7;",
    ];

    const windows = [
      "const EXAM_WEEK_DAYS = 7;",
      "export const PLACEMENT_WEEK_DAYS = 7;",
      "const QUIET_AFTER_DAYS = 7;",
      "const STUDY_DAYS_PER_WEEK = 5;",
      "const WEEK_DAYS = 70;",
      "const week = 7;",
    ];

    assert.deepEqual(
      weekCopies("apps/main/e2e/week.test.ts", copies),
      copies.map((_, index) => index + 1),
    );

    assert.deepEqual(weekCopies("packages/core/src/week.ts", windows), []);

    assert.deepEqual(
      weekCopies("packages/utils/src/date.ts", ["export const DAYS_PER_WEEK = 7;"]),
      [],
    );
  });

  it("blocks credentials and asks about new entry points", () => {
    const flags = auditDiff(
      [
        file("apps/main/src/config.ts", [`const key = "${LIVE_KEY}";`]),
        file("apps/main/src/app/api/x/route.ts", ["export async function POST() {}"], true),
      ],
      () => false,
    );

    assert.deepEqual(
      flags.map((flag) => `${flag.rule.name}${flag.rule.blocks ? " (blocks)" : ""}`),
      ["Secret (blocks)", "Route handler"],
    );

    assert.match(
      renderAudit(flags).join("\n"),
      /\*\*must fix\*\* \*\*Secret\*\*: apps\/main\/src\/config\.ts:1/u,
    );
  });

  it("asks about work per item on the server and actions not pinned to a commit", () => {
    const loop = file("packages/core/src/goals/x.ts", [
      "await Promise.all(ids.map(async (id) => {",
    ]);

    const sha = "3d3c42e5aac5ba805825da76410c181273ba90b1";

    const workflow = file(".github/workflows/ci.yml", [
      `      - uses: actions/checkout@${sha} # v7`,
      "      - uses: actions/setup-node@v6",
    ]);

    assert.deepEqual(names([loop, workflow]), ["Work per item 1", "Unpinned action 2"]);
  });

  it("asks what a retry loop or wrapper covers that the defaults miss, leaving maxRetries to lint", () => {
    const step = file("apps/api/src/workflows/v2/lessons/steps/write.ts", [
      "writeLessonStep.maxRetries = 1;",
      "const written = await withAiRetry(() => write(input));",
      'throw new RetryableError("Busy", { retryAfter: "1m" });',
      "const options = { maxRetries: 5, model };",
      "const MAX_ATTEMPTS = 3;",
      "for(let attempt = 0; attempt < 3; attempt += 1) {",
      "while (attempts < limit) {",
      'response.headers.set("Retry-After", "5");',
      "const wait = decision.retryAfterSeconds;",
      "function getRetryAfter(headers: Headers) {",
      "if (isRetryableTransferError(error)) {",
      "for (const attempt of answers) {",
    ]);

    assert.deepEqual(names([step]), ["Custom retry 2,5,6,7", "Workflow step 2"]);
  });

  it("asks whether work after the response should be a follow-up, but not about analytics", () => {
    const core = file("packages/core/src/mistakes/record-mistake.ts", [
      "after(() => resolveMistakeCause(request));",
      "  after(async () => {",
      "after(() => trackLearnerEvents({ events, userId }));",
      "after(async () => trackSignUp(user));",
      "after(() => resolveMistakeCause({ ...request, trackChanges: true }));",
      "after(() => { trackLearnerEvents({ events, userId }); void classify(); });",
      "const after = await readAfter();",
      "list.after(node);",
      "afterEach(() => {});",
    ]);

    assert.deepEqual(names([core]), ["Work after the response 1,2,5,6"]);
    assert.deepEqual(names([file("apps/admin/src/x.ts", ["after(() => write());"])]), []);
  });

  it("asks which request reaches a model task imported in core or an API route", () => {
    const lines = [
      'import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";',
      'import { type ExamCard, writeExamCard } from "@zoonk/ai/tasks/language/exam-speaking-card";',
      '} from "@zoonk/ai/tasks/language/gemini-live/gemini-live-session";',
      'import { type ExamCard } from "@zoonk/ai/tasks/language/exam-speaking-card";',
      'import type { ExamCard } from "@zoonk/ai/tasks/language/exam-speaking-card";',
      'import { lessonVisualSchema, type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";',
      'import { SPEAKING_EXAMS } from "@zoonk/ai/tasks/language/exam-speaking-exams";',
      'export type { LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";',
      'import { type ExamCard as Card, SPEAKING_EXAMS as EXAMS } from "@zoonk/ai/tasks/x";',
      'import { lessonVisualSchema as visualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";',
    ];

    assert.deepEqual(
      names([
        file("packages/core/src/language/conversations/start.ts", lines),
        file("apps/api/src/app/v1/calls/route.ts", lines.slice(0, 1)),
        file("apps/api/src/workflows/calls/steps/write.ts", lines.slice(0, 1)),
        file("packages/core/src/language/conversations/start.test.ts", lines.slice(0, 1)),
        file("packages/core/src/library/items/_test-utils/items.ts", lines.slice(0, 1)),
      ]),
      ["Model task in reach of a request 1,2,3", "Model task in reach of a request 1"],
    );
  });

  it("asks whether Main forwards a whole operation to the API", () => {
    const action = file("apps/main/src/app/[lang]/goals/goal-actions.ts", [
      'const response = await postAsLearner({ path: "/v1/goals" });',
    ]);

    const client = file("apps/main/src/lib/api/learner-api.ts", [
      "export async function postAsLearner({",
    ]);

    const helper = file("apps/main/src/lib/learner/_test-utils/goals.ts", [
      'await postAsLearner({ path: "/v1/goals" });',
    ]);

    assert.deepEqual(names([action, client, helper]), ["API work started by a learner's app 1"]);
  });

  it("reads a long malformed import without backtracking for seconds", () => {
    const repeatedSpecifiers = 40;
    const started = performance.now();
    const line = `import { ${"TYPE ".repeat(repeatedSpecifiers)}write } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";`;

    assert.deepEqual(names([file("packages/core/src/x.ts", [line])]), [
      "Model task in reach of a request 1",
    ]);

    assert.ok(performance.now() - started < 100);
  });

  it("asks which bug a new test catches, on every platform, and not about helpers", () => {
    const vitest = ['it("keeps the streak", async () => {', "  const goal = await getGoal();"];

    assert.deepEqual(names([file("packages/core/src/streaks.test.ts", vitest)]), ["New test 1"]);
    assert.deepEqual(names([file("packages/core/src/streaks.ts", vitest)]), []);

    const setup = [
      'test.describe("goal", () => {',
      '  test.step("opens", async () => {',
      "  test.setTimeout(60_000);",
    ];

    assert.deepEqual(names([file("apps/main/e2e/goal.test.ts", setup)]), []);

    const native = [
      file("apps/main/e2e/goal.spec.ts", ['test.each(["en"])("%s", () => {']),
      file("apps/android/app/src/test/GoalTest.kt", ["  @Test", "  fun keepsGoal() {"]),
      file("apps/android/app/src/testDebug/kotlin/GoalShots.kt", [
        "  @Test",
        "  fun drawsGoal() {",
      ]),
      file("apps/apple/ZoonkTests/GoalTests.swift", ["  func testKeepsGoal() {"]),
      file("apps/apple/ZoonkTests/HostedView.swift", ["  func testDrawsGoal() {"]),
    ];

    for (const test of native) {
      assert.deepEqual(names([test]), ["New test 1"], test.path);
    }
  });

  it("asks whether a migration is safe on production data", () => {
    const migration = file(
      "packages/db/src/migrations/app/1_x/ops.json",
      [
        'ALTER TABLE "goal" ADD COLUMN "focus" text NOT NULL',
        'CREATE INDEX "goal_focus_idx" ON "goal" ("focus")',
        'ALTER TABLE "goal" ADD COLUMN "note" text',
        `ALTER TABLE "goal" ADD COLUMN "state" text DEFAULT ('new') NOT NULL`,
      ].map((statement) => `"sql": ${JSON.stringify(statement)},`),
    );

    assert.deepEqual(names([migration]), ["Migration 1,2"]);
  });

  it("asks about every added comment but leaves tool directives to their own rule", () => {
    const lines = [
      "/** Loads the goal. */",
      "const goal = await getGoal(); // the learner's goal",
      "{/* Header */}",
      "/* oxlint-disable no-console -- This CLI prints. */",
      "// @ts-expect-error -- The library's types miss this overload.",
      'const url = "https://zoonk.com";',
    ];

    assert.deepEqual(names([file("apps/main/src/goal.tsx", lines)]), [
      "Rule or test turned off 4,5",
      "Comment 1,2,3",
    ]);

    assert.deepEqual(names([file("apps/apple/Zoonk/Goal.swift", ["// MARK: - Goal"])]), [
      "Comment 1",
    ]);
  });
});

describe("questioning suppressions", () => {
  it("asks about every added suppression, a reason after `--` included", () => {
    const lines = [
      "// oxlint-disable-next-line no-await-in-loop -- Each answer reads the last one's state.",
      "/* eslint-disable no-await-in-loop */",
      "/* oxlint-enable no-await-in-loop */",
      "const answers = await Promise.all(items.map(answer));",
    ];

    assert.deepEqual(names([file("scripts/dev/answers.mts", lines)]), [
      "Rule or test turned off 1,2",
    ]);
  });
});

describe("questioning server cost", () => {
  it("asks about a list read, a transaction and SQL built from text", () => {
    const lines = [
      "const goals = await prisma.orm.public.Goal.where({ userId }).all();",
      "await Promise.all([first(), second()]);",
      "return prisma.transaction(async (tx) => save(tx));",
      "await executeSql(new Sql([text], []), tx);",
      "await executeSql(sql`DELETE FROM goals`, tx);",
    ];

    assert.deepEqual(names([file("packages/core/src/goals/save.ts", lines)]), [
      "Code or SQL built from strings 4",
      "List read 1",
      "Transaction 3",
    ]);
  });

  it("asks how many model calls a workflow step repeats on a retry", () => {
    const lines = [
      '  "use step";',
      "  const draft = await writeLessonContent(input);",
      "  'use step';",
    ];

    assert.deepEqual(
      names([
        file("apps/api/src/workflows/lessons/steps/write-lesson-step.ts", lines),
        file("apps/api/src/workflows/_shared/generation-failed-step.ts", lines.slice(1, 2)),
        file("apps/api/src/workflows/lessons/steps/write-lesson-step.test.ts", lines),
        file("apps/api/src/workflows/lessons/lesson-content-workflow.ts", lines.slice(1, 2)),
        file("packages/core/src/library/lessons/write.ts", lines),
      ]),
      ["Workflow step 1,2,3", "Workflow step 1"],
    );
  });

  it("asks what a prompt open to training reads", () => {
    const task = file("packages/core/src/library/curriculum/skill-graph.ts", [
      "    libraryInput: true,",
      "    libraryInput: false,",
      "const libraryInput = true;",
    ]);

    assert.deepEqual(names([task]), ["Prompt open to training 1"]);
  });
});
