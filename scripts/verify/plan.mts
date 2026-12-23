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

/**
 * `pnpm verify:diff --plan` turns the changed paths into the tests, pages and devices they need;
 * `pnpm check` holds every static check. A check runs before each commit or before the PR is marked
 * ready; what a path can't tell becomes a question.
 */
export function planChecks(input: PlanInput): Plan {
  const paths = input.files.map((file) => file.path);
  // A deleted path decides which checks apply, but no command opens it.
  const changed = [...paths, ...input.deleted];
  const code = paths.filter((path) => CODE.test(path));

  const checks: PlannedCheck[] = [
    check("check", "pnpm check", "every static check CI runs, with its fixes applied", {
      evidence: "exit 0, and what it fixed committed",
    }),
    ...codeChecks(input, code),
    ...pathChecks(input, changed),
    ...pageChecks(input, changed),
    ...(changed.some((path) => !/\.mdx?$/u.test(path))
      ? [
          check(
            "verify-diff",
            `pnpm verify:diff --base ${shellQuote(input.base)}`,
            "the whole branch's diff, once, before the PR is marked ready",
            { evidence: "each item fixed or answered in your handoff", stage: "ready" },
          ),
        ]
      : []),
  ];

  return { checks, questions: learnerPathQuestions(input, changed) };
}
