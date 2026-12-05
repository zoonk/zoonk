import { usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";

export const EXAM_GOAL_ANSWERS = ["choice", "country", "paper"] as const;

type Answers = Partial<Record<(typeof EXAM_GOAL_ANSWERS)[number], string>>;

function parseChoice(choice: string) {
  const [group = "", option = ""] = choice.split("=", 2).map((part) => part.trim());

  if (!group || !option) {
    throw usageError(
      `Write --choice as "<group>=<option>": ${commandUsage("staff repair-exam-goal")}`,
    );
  }

  return { group, subjects: [option] };
}

function toAnswer({ choice, country, paper }: Answers) {
  if (choice !== undefined) {
    return { choice: parseChoice(choice) };
  }

  return paper === undefined ? { country: country?.toUpperCase() } : { paper };
}

export function examGoalRepairCommand(
  [goalId]: string[],
  { apply, ...answers }: Answers & { apply?: boolean },
) {
  if (EXAM_GOAL_ANSWERS.filter((name) => answers[name] !== undefined).length !== 1) {
    throw usageError(
      `Give one of --country, --choice or --paper, from the learner's own words: ${commandUsage("staff repair-exam-goal")}`,
    );
  }

  return {
    name: "request",
    request: {
      body: { apply: apply === true, goalId, ...toAnswer(answers) },
      method: "POST",
      path: "/staff/exam-goal-repair",
    },
  } as const;
}
