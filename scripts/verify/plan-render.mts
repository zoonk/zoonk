import { type Plan, type PlannedCheck, type Stage } from "./plan-check.mts";

const PATHS_SHOWN = 3;

const STAGES: { stage: Stage; title: string }[] = [
  { stage: "commit", title: "Before each commit" },
  { stage: "ready", title: "Before the PR is marked ready" },
];

function renderCheck(check: PlannedCheck): string {
  const what = check.kind === "command" ? `\`${check.command}\`` : check.command;
  const needs = check.needs.length > 0 ? ` Needs: ${check.needs.join("; ")}.` : "";
  return `- \`${check.id}\`: ${what}\n  Why: ${check.why}.${needs} Report: ${check.evidence}.`;
}

function shown(paths: string[]): string {
  const more = paths.length - PATHS_SHOWN;
  return `${paths.slice(0, PATHS_SHOWN).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

export function renderPlan(plan: Plan, heading: string): string {
  return [
    heading,
    "",
    "Run each check, fix what fails, and report its command and result. `<name>` is a value to fill.",
    "",
    ...STAGES.flatMap(({ stage, title }) => {
      const checks = plan.checks.filter((check) => check.stage === stage);

      return checks.length > 0
        ? [`## ${title}`, "", ...checks.map((check) => renderCheck(check)), ""]
        : [];
    }),
    ...(plan.questions.length > 0
      ? [
          "## Questions the paths can't answer",
          "",
          ...plan.questions.map(
            (question) =>
              `- \`${question.id}\`: ${question.question} If yes, ${question.ifYes}. (${shown(question.paths)})`,
          ),
        ]
      : []),
  ].join("\n");
}
