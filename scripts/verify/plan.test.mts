import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "vitest";
import { type ChangedFile, type Flag } from "./diff-audit.mts";
import { type PlanInput, type Workspace } from "./plan-check.mts";
import { pagesOf } from "./plan-pages.mts";
import { planChecks } from "./plan.mts";

const WORKSPACES: Workspace[] = [
  { dir: "apps/main", name: "main", scripts: ["i18n", "i18n:lint", "test", "typecheck"] },
  { dir: "packages/core", name: "@zoonk/core", scripts: ["test", "typecheck"] },
  { dir: "packages/db", name: "@zoonk/db", scripts: ["db:generate", "typecheck"] },
];

const PAGES = [
  "apps/main/src/app/[lang]/(app)/today/page.tsx",
  "apps/main/src/app/[lang]/(app)/(catalog)/b/[brandSlug]/page.tsx",
];

function file(path: string, lines: string[] = ["const a = 1;"], created = false): ChangedFile {
  return {
    added: lines.map((text, index) => ({ line: index + 1, text })),
    created,
    path,
    removed: [],
  };
}

function plan(files: ChangedFile[], extra: Partial<PlanInput> = {}) {
  return planChecks({
    base: "origin/main",
    deleted: [],
    files,
    flags: [],
    tracked: [...PAGES, "packages/core/src/goals/read-goal.test.ts"],
    workspaces: WORKSPACES,
    ...extra,
  });
}

function commands(result: ReturnType<typeof plan>): Record<string, string> {
  return Object.fromEntries(result.checks.map((check) => [check.id, check.command]));
}

function words(command: string | undefined, prefix: string): string[] {
  return execFileSync("bash", ["-c", `printf '%s\\n' ${command?.slice(prefix.length)}`], {
    encoding: "utf8",
  })
    .trim()
    .split("\n");
}

describe("planning the checks a diff needs", () => {
  it("asks only for the docs checks on a docs-only change", () => {
    const result = plan([file(".agents/skills/verify/SKILL.md")]);

    assert.deepEqual(commands(result), {
      "agent-rules": "pnpm agent-rules:check",
      "diff-check": "git diff --check",
      format: "pnpm exec oxfmt .agents/skills/verify/SKILL.md",
    });

    assert.deepEqual(result.questions, []);
  });

  it("quotes paths a shell would read, so each planned command runs as printed", () => {
    const route = "apps/main/src/app/[lang]/(app)/(learn)/plan/journey-client.tsx";
    const test = "apps/main/src/app/[lang]/(app)/(learn)/plan/journey-client.test.tsx";
    const script = "scripts/verify/it's.mts";

    const result = plan([file(route), file(script)], {
      tracked: [...PAGES, test, "scripts/verify/it's.test.mts"],
    });

    assert.deepEqual(words(commands(result).format, "pnpm exec oxfmt "), [route, script]);
    assert.deepEqual(words(commands(result).lint, "pnpm lint "), [route, script]);

    assert.deepEqual(words(commands(result)["test:main"], "pnpm --filter main test "), [
      "src/app/[lang]/(app)/(learn)/plan/journey-client.test.tsx",
    ]);

    assert.deepEqual(words(commands(result)["test:scripts"], "pnpm exec vitest run "), [
      "scripts/verify/it's.test.mts",
    ]);

    assert.equal(commands(result).lint, `pnpm lint '${route}' 'scripts/verify/it'\\''s.mts'`);
  });

  it("runs the test beside a changed core file on the test database, and typechecks its importers", () => {
    const result = plan([file("packages/core/src/goals/read-goal.ts")]);
    const test = result.checks.find((check) => check.id === "test:@zoonk/core");

    assert.equal(test?.command, "pnpm --filter @zoonk/core test src/goals/read-goal.test.ts");
    assert.match(test?.needs.join("; ") ?? "", /test database/u);
    assert.equal(commands(result).typecheck, "pnpm turbo typecheck --filter=...@zoonk/core");
    assert.equal(commands(result).lint, "pnpm lint packages/core/src/goals/read-goal.ts");
    assert.equal(commands(result).audit, undefined);

    assert.deepEqual(
      result.questions.map((question) => question.id),
      ["cross-model-review"],
    );
  });

  it("runs a folder's tests through the queue when no test sits beside the file", () => {
    const result = plan(
      [
        file("packages/core/src/plans/place.ts"),
        file("packages/core/src/plans/_utils/order.ts"),
        file("packages/core/src/plans/plan.test.ts"),
      ],
      { tracked: ["packages/core/src/plans/plan.test.ts"] },
    );

    assert.equal(
      commands(result)["test:@zoonk/core"],
      "pnpm dev:queue pnpm --filter @zoonk/core test src/plans",
    );
  });

  it("climbs to the nearest folder with tests, and skips the run when no folder has any", () => {
    const nested = plan([file("packages/core/src/goals/_utils/order.ts")]);

    assert.equal(
      commands(nested)["test:@zoonk/core"],
      "pnpm dev:queue pnpm --filter @zoonk/core test src/goals",
    );

    const root = plan([file("packages/core/vitest.config.mts")]);

    assert.equal(
      commands(root)["test:@zoonk/core"],
      "pnpm dev:queue pnpm --filter @zoonk/core test",
    );

    const bare = plan([file("packages/core/src/goals/_utils/order.ts")], { tracked: [] });

    assert.equal(commands(bare)["test:@zoonk/core"], undefined);
  });

  it("runs api integration tests in the workflow config that includes them", () => {
    const api: Workspace = {
      dir: "apps/api",
      name: "api",
      scripts: ["test", "test:workflow", "typecheck"],
    };

    const result = plan(
      [
        file("apps/api/src/workflows/plan/plan-workflow.integration.test.ts"),
        file("apps/api/src/workflows/plan/steps/save-plan.ts"),
        file("apps/api/src/lib/parse.ts"),
      ],
      {
        tracked: [
          "apps/api/src/workflows/plan/plan-workflow.integration.test.ts",
          "apps/api/src/workflows/plan/steps/save-plan.integration.test.ts",
          "apps/api/src/lib/parse.test.ts",
        ],
        workspaces: [...WORKSPACES, api],
      },
    );

    assert.equal(commands(result)["test:api"], "pnpm --filter api test src/lib/parse.test.ts");

    assert.equal(
      commands(result)["test:workflow:api"],
      "pnpm --filter api test:workflow src/workflows/plan/plan-workflow.integration.test.ts src/workflows/plan/steps/save-plan.integration.test.ts",
    );
  });

  it("keeps api unit tests out of the workflow config and runs a changed workflow's integration tests", () => {
    const api: Workspace = {
      dir: "apps/api",
      name: "api",
      scripts: ["test", "test:workflow", "typecheck"],
    };

    const tracked = [
      "apps/api/src/workflows/lessons/language-lesson-review.test.ts",
      "apps/api/src/workflows/lessons/lesson-content-retries.integration.test.ts",
      "apps/api/src/workflows/lessons/lesson-content-workflow.test.ts",
      "apps/api/src/workflows/lessons/lesson-content-workflow.ts",
      "apps/api/src/workflows/lessons/steps/claim-lesson-content-step.ts",
    ];

    const lessons = (paths: string[]) =>
      commands(
        plan(
          paths.map((path) => file(path)),
          { tracked, workspaces: [...WORKSPACES, api] },
        ),
      );

    const both = lessons([
      "apps/api/src/workflows/lessons/language-lesson-review.test.ts",
      "apps/api/src/workflows/lessons/lesson-content-workflow.ts",
    ]);

    assert.equal(
      both["test:api"],
      "pnpm --filter api test src/workflows/lessons/language-lesson-review.test.ts src/workflows/lessons/lesson-content-workflow.test.ts",
    );

    assert.equal(
      both["test:workflow:api"],
      "pnpm dev:queue pnpm --filter api test:workflow src/workflows/lessons",
    );

    const unitOnly = lessons(["apps/api/src/workflows/lessons/language-lesson-review.test.ts"]);

    assert.equal(unitOnly["test:workflow:api"], undefined);

    const step = lessons(["apps/api/src/workflows/lessons/steps/claim-lesson-content-step.ts"]);

    assert.equal(step["test:api"], "pnpm dev:queue pnpm --filter api test src/workflows/lessons");

    assert.equal(
      step["test:workflow:api"],
      "pnpm dev:queue pnpm --filter api test:workflow src/workflows/lessons",
    );

    const setup = lessons(["apps/api/setup-workflow-tests.ts"]);

    assert.equal(setup["test:api"], "pnpm dev:queue pnpm --filter api test");
    assert.equal(setup["test:workflow:api"], "pnpm dev:queue pnpm --filter api test:workflow");

    const deleted = commands(
      plan([file("apps/api/src/workflows/lessons/lesson-content-workflow.ts")], {
        deleted: ["apps/api/src/workflows/lessons/lesson-content-retries.integration.test.ts"],
        tracked,
        workspaces: [...WORKSPACES, api],
      }),
    );

    assert.equal(deleted["test:workflow:api"], undefined);
  });

  it("measures the pages a route file belongs to and asks what only a reader can tell", () => {
    const result = plan(
      [
        file("apps/main/src/app/[lang]/(app)/today/today-header.tsx"),
        file("apps/main/src/app/[lang]/(app)/(catalog)/b/[brandSlug]/page.tsx"),
      ],
      {
        flags: [
          {
            lines: [1],
            path: "x",
            rule: { name: "Effect", question: "", role: "engineering" },
            sample: "",
          } satisfies Flag,
        ],
      },
    );

    assert.equal(
      commands(result)["pages:main"],
      "pnpm verify:pages --email <persona>@zoonk.test --press --throttle --nav --baseline <a run saved before the change> --soak 10 /today /b/<brandSlug>",
    );

    assert.deepEqual(
      result.questions.map((question) => question.id),
      ["learner-sees", "native-parity", "cross-model-review"],
    );
  });

  it("asks someone to look at a learner's screen, whichever package holds it", () => {
    for (const path of [
      "packages/learn/src/today/today-header.tsx",
      "packages/learner-web/src/today/today-client.tsx",
    ]) {
      const asked = new Set(plan([file(path)]).questions.map((question) => question.id));

      assert.ok(asked.has("learner-sees"), path);
      assert.ok(asked.has("native-parity"), path);
    }
  });

  it("finds every page under an app's root layout", () => {
    const pages = [
      "apps/admin/src/app/(private)/users/page.tsx",
      "apps/admin/src/app/login/page.tsx",
    ];

    assert.deepEqual(pagesOf("apps/admin/src/app/layout.tsx", pages), {
      app: "admin",
      urls: ["/users", "/login"],
    });
  });

  it("finds the pages under a changed layout", () => {
    assert.deepEqual(pagesOf("apps/main/src/app/[lang]/(app)/layout.tsx", PAGES), {
      app: "main",
      urls: ["/today", "/b/<brandSlug>"],
    });

    assert.equal(pagesOf("apps/main/src/lib/dates.ts", PAGES), null);
  });

  it("asks for a migration with a schema change, and generates the client", () => {
    const result = plan([file("packages/db/src/prisma/models/goals.prisma", ["  focus String"])]);

    assert.equal(commands(result)["db-generate"], "pnpm db:generate");
    assert.ok(result.questions.some((question) => question.id === "migration"));
  });

  it("lets a deleted route decide the checks, but keeps it out of commands that open files", () => {
    const route = "apps/api/src/app/v1/catalog/categories/route.ts";
    const api: Workspace = { dir: "apps/api", name: "api", scripts: ["test", "typecheck"] };
    const result = plan([], { deleted: [route], workspaces: [...WORKSPACES, api] });

    assert.deepEqual(
      ["openapi", "android:check", "apple:check", "knip", "typecheck", "verify-diff"].map((id) =>
        Boolean(commands(result)[id]),
      ),
      [true, true, true, true, true, true],
    );

    assert.ok(result.checks.every((check) => !check.command.includes(route)));
    assert.equal(commands(result).format, undefined);
    assert.equal(commands(result).lint, undefined);
    assert.equal(commands(result)["test:api"], undefined);
  });

  it("checks dependencies, the lockfile and a Next.js upgrade", () => {
    const result = plan([
      file("pnpm-workspace.yaml", ["  next: 16.5.0"]),
      file("pnpm-lock.yaml", ["  next@16.5.0:"]),
    ]);

    assert.deepEqual(
      ["knip", "audit", "agent-rules-sync"].map((id) => commands(result)[id]),
      ["pnpm knip", "pnpm audit --audit-level high", "pnpm agent-rules:sync"],
    );
  });

  it("runs knip when a file stops importing a module, which can leave that module unused", () => {
    assert.deepEqual(
      [
        'import { OpenPageHere } from "@zoonk/ui/components/open-page-here";',
        '} from "@zoonk/ui/components/open-page-here";',
        "  const a = 1;",
      ].map(
        (line) =>
          commands(plan([{ ...file("packages/player/src/log.tsx", []), removed: [line] }])).knip,
      ),
      ["pnpm knip", "pnpm knip", undefined],
    );
  });

  it("builds a changed app by its package name, and only apps that have a build", () => {
    const apps: Workspace[] = [
      { dir: "apps/admin", name: "admin", scripts: ["build", "typecheck"] },
      { dir: "apps/cli", name: "@zoonk/cli", scripts: ["typecheck"] },
    ];

    const result = plan([file("apps/admin/next.config.ts"), file("apps/cli/package.json")], {
      workspaces: [...WORKSPACES, ...apps],
    });

    assert.equal(commands(result)["build:admin"], "pnpm build --filter=admin");
    assert.equal(commands(result)["build:@zoonk/cli"], undefined);
    assert.equal(commands(result)["build:cli"], undefined);
  });

  it("runs a changed E2E spec with its own suite, not Vitest", () => {
    const result = plan([file("apps/main/e2e/today.test.ts")]);

    assert.equal(commands(result)["e2e:main"], "pnpm e2e:main e2e/today.test.ts");
    assert.equal(commands(result)["test:main"], undefined);
  });

  it("reads every public page at every width when the public site's words or layout change", () => {
    const changes = [
      "apps/main/messages/pt.po",
      "apps/main/src/components/public/public-site.css",
      "apps/main/src/components/marketing/index-hero.tsx",
      "apps/main/src/components/catalog-site/catalog-index.tsx",
      "apps/main/src/components/pricing/studio-plans.tsx",
      "apps/main/src/app/[lang]/features/[slug]/page.tsx",
    ];

    for (const path of changes) {
      assert.equal(commands(plan([file(path)])).widths, "pnpm verify:widths", path);
    }

    for (const path of [
      "packages/learn/messages/pt.po",
      "apps/main/src/components/marketing/plate-stills.test.ts",
    ]) {
      assert.equal(commands(plan([file(path)])).widths, undefined, path);
    }
  });

  it("translates a workspace whose code adds a string", () => {
    const result = plan([file("apps/main/src/components/x.tsx", ['  const label = t("Start");'])]);

    assert.equal(
      commands(result)["i18n:main"],
      "pnpm --filter main i18n && pnpm --filter main i18n:lint",
    );
  });
});
