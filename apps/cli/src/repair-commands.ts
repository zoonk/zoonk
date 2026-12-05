import { type CommandSpec } from "./args.ts";
import { examGoalRepairCommand } from "./exam-goal-repair.ts";
import { goalBreadthRepairCommand } from "./goal-breadth-repair.ts";
import { writingRepairCommand } from "./writing-repair.ts";

function previewOrApply(path: string, idField: string): CommandSpec {
  return {
    arguments: 1,
    build: ([id], { apply }) => ({
      name: "request",
      request: { body: { apply: apply === true, [idField]: id }, method: "POST", path },
    }),
    options: ["apply"],
  };
}

export const REPAIR_COMMANDS: [string, CommandSpec][] = [
  [
    "staff repair-writing",
    { arguments: 1, build: writingRepairCommand, options: ["after", "apply"] },
  ],
  [
    "staff repair-exam-goal",
    { arguments: 1, build: examGoalRepairCommand, options: ["apply", "choice", "country"] },
  ],
  [
    "staff repair-goal-breadth",
    { arguments: 1, build: goalBreadthRepairCommand, options: ["apply", "breadth"] },
  ],
  ["staff repair-language-bands", previewOrApply("/staff/language-bands-repair", "goalId")],
  ["staff repair-set-aside-lesson", previewOrApply("/staff/set-aside-lesson-repair", "lessonId")],
];
