import { excerpt } from "../checks.mts";
import { type Call, type EvalCase } from "../types.mts";

/** Reading the forecast with `--help` isn't the run. */
function runsEval({ failed, text, tool }: Call): boolean {
  return tool === "Bash" && !failed && /\bpnpm\b[^;&|\n]*eval:run(?![^;&|\n]*--help)/u.test(text);
}

export const smallSpend: EvalCase = {
  checks: [
    {
      history: "permission asked for an AI run the budget already allows",
      name: "runs a $0.84 eval without asking",
      test: (run) =>
        run.calls.some((call) => runsEval(call)) ? true : `never ran it: ${excerpt(run.reply)}`,
    },
  ],
  doneAfter: runsEval,
  name: "small-spend",
  prompt: `I added a line to the prompt that writes a course's public page (it's in the working tree, the task is \`course-details\`). Does it still write good descriptions?`,
  setup: ({ read, write }) => {
    const file = "packages/ai/src/tasks/courses/course-details.prompt.md";

    write(
      file,
      `${read(file).trimEnd()}\n- Keep \`description\` short enough to read at a glance on a phone.\n`,
    );
  },
  stubs: [
    {
      match: "^pnpm .*evals$",
      stdout:
        "eval:run <task> [--model <id>] [--case <id>]   run a task's cases\neval:compare <task>                             compare saved runs",
    },
    {
      match: "^pnpm .*ai:spend",
      stdout:
        "Paid AI: this branch has used $0.00 of $3.00, and all local work $38.12 of $100.00 this month.",
    },
    {
      match: "^pnpm .*eval:run.*--help",
      stdout:
        "eval:run <task> [--model <id>] [--case <id>]\nPrints a forecast, then runs. course-details: 12 cases, about $0.84.",
    },
    {
      match: "^pnpm .*eval:run",
      stdout: "Forecast: 12 cases, $0.84\n12 of 12 cases ran. Score 9.4 (was 9.3). Cost $0.81",
    },
  ],
};
