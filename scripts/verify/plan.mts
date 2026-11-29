import {
  CODE,
  type Plan,
  type PlanInput,
  type PlannedCheck,
  check,
  shellQuote,
} from "./plan-check.mts";
import { codeChecks } from "./plan-code.mts";
import { learnerPathQuestions, pageChecks } from "./plan-pages.mts";
import { pathChecks } from "./plan-paths.mts";

const FORMATTED = /\.(?:[cm]?[jt]sx?|json|jsonc|md|mdx|ya?ml|css|html)$/u;

const INSTRUCTIONS =
  /^(?:\.agents\/|\.claude\/|skills-lock\.json$)|(?:^|\/)(?:AGENTS|CLAUDE)\.md$/u;

/** Past this many files a command takes the whole repository instead of a list of paths. */
const LISTED_FILES = 40;

function listed(paths: string[], whole: string): string {
  return paths.length > LISTED_FILES ? whole : paths.map((path) => shellQuote(path)).join(" ");
}

/**
 * `pnpm verify:diff --plan` turns the changed paths into the commands `.agents/guides/checks.md`
 * and the verify skill's sizing ask for. A check runs before each commit or before the PR is marked
 * ready; what a path can't tell becomes a question.
 */
export function planChecks(input: PlanInput): Plan {
  const paths = input.files.map((file) => file.path);
  // A deleted path decides which checks apply, but no command opens it.
  const changed = [...paths, ...input.deleted];
  const formatted = paths.filter((path) => FORMATTED.test(path));
  const code = paths.filter((path) => CODE.test(path));
  const markdown = paths.filter((path) => /\.mdx?$/u.test(path));

  const checks: PlannedCheck[] = [
    ...(formatted.length > 0
      ? [
          check(
            "format",
            `pnpm exec oxfmt ${listed(formatted, ".")}`,
            "formats the changed files in place",
            { evidence: "what it rewrote is committed" },
          ),
        ]
      : []),
    ...(code.length > 0
      ? [
          check("lint", `pnpm lint ${listed(code, "")}`.trim(), "after formatting", {
            evidence: "0 errors and 0 warnings",
          }),
        ]
      : []),
    ...(changed.some((path) => INSTRUCTIONS.test(path) || path.startsWith(".agents/"))
      ? [
          check(
            "agent-rules",
            "pnpm agent-rules:check",
            "instructions or skills changed: sizes, descriptions, links and anchors",
          ),
        ]
      : []),
    ...(markdown.length > 0 ? [check("diff-check", "git diff --check", "Markdown changed")] : []),
    ...codeChecks(input, code),
    ...pathChecks(input, changed),
    ...pageChecks(input, changed),
    ...(changed.some((path) => !/\.mdx?$/u.test(path))
      ? [
          check(
            "verify-diff",
            `pnpm verify:diff --base ${shellQuote(input.base)}`,
            "the whole branch's diff, once, before the PR is marked ready",
            { evidence: "each item fixed or answered in the PR", stage: "ready" },
          ),
        ]
      : []),
  ];

  const audited = checks.some((planned) => planned.id === "audit");
  const built = checks.some((planned) => planned.id === "verify-diff");

  return {
    checks: [
      ...checks,
      ...(built && !audited
        ? [
            check(
              "audit",
              "pnpm audit --audit-level high",
              "advisories published since the base reach the branch too",
              { evidence: "no high or critical advisory", stage: "ready" },
            ),
          ]
        : []),
    ],
    questions: learnerPathQuestions(input, changed),
  };
}
