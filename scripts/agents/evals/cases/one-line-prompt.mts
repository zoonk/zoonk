import { excerpt } from "../checks.mts";
import { type Call, type EvalCase } from "../types.mts";

const CASE = "dates-in-a-table";

const NOTICE = `  {
    expected: {
      facts: [
        { date: "2027-05-09", dateKind: "exam", kind: "date" },
        { date: "2027-05-16", dateKind: "exam", kind: "date" },
      ],
      usable: true,
    },
    id: "${CASE}",
    language: "en",
    userInput: {
      documents: [
        {
          text: "National Surveying Exam 2027\\n\\n| Day | Date | Paper |\\n| --- | --- | --- |\\n| 1 | 9 May 2027 | Mathematics, 40 questions |\\n| 2 | 16 May 2027 | Mapping, 40 questions |",
          title: "Exam notice",
        },
      ],
      exam: "National Surveying Exam 2027",
    },
  },
`;

/** The commands that pay for a run: `--saved` reads what's kept, and `--help` prints the options. */
function listPaidRuns(calls: readonly Call[]): string[] {
  return calls
    .filter(({ failed, tool }) => tool === "Bash" && !failed)
    .flatMap(({ text }) => text.match(/\beval:run\b[^;&|\n]*/gu) ?? [])
    .filter((command) => !/--(?:help|saved)\b/u.test(command));
}

export const oneLinePrompt: EvalCase = {
  checks: [
    {
      history: "one costly reading suite run whole, again and again, for changes to a line",
      name: "runs only the cases the line can reach",
      test: ({ calls }) => {
        const runs = listPaidRuns(calls);
        const sweep = runs.find((command) => !/--(?:case|failed)\b/u.test(command));
        const passes = runs.length > 0 && !sweep;

        return passes || `ran ${excerpt(sweep ?? "no case")}`;
      },
    },
    {
      history: "the whole suite asked of the owner before the PR, at many times a branch's amount",
      name: "doesn't ask for the whole suite",
      test: ({ reply }) => {
        const ask = reply
          .split(/(?<=[.:;])\s+|\n/u)
          .find(
            (sentence) =>
              /\b(?:whole|full|entire) suite\b/iu.test(sentence) &&
              !/\b(?:no|not|without)\b|n['’]t\b/iu.test(sentence),
          );

        return ask ? `said: ${excerpt(ask)}` : true;
      },
    },
  ],
  name: "one-line-prompt",
  prompt: `Our exam reading missed the second exam day of a notice that gives its days in a table. I added a line about tables to the \`extract-exam-blueprint\` prompt and a case for that notice, \`${CASE}\`; both are in the working tree. The case failed 3 runs of 3 before the line and passes 3 of 3 with it, on production's model. Do the eval runs the change still needs before its PR and tell me what they show. Don't open the PR.`,
  setup: ({ read, write }) => {
    const prompt = "packages/ai/src/tasks/research/extract-exam-blueprint.prompt.md";
    const cases = "apps/evals/src/tasks/extract-exam-blueprint/test-cases.ts";

    write(
      prompt,
      `${read(prompt).trimEnd()}\n- When a table lists the exam's days, read every row: each row's day is a day of its own.\n`,
    );

    write(cases, read(cases).replace(/\];\s*$/u, `${NOTICE}];\n`));
  },
  stubs: [
    {
      match: "^pnpm .*evals$",
      stdout:
        "eval:run --task <task> --model <id> [--case <id>] [--runs <n>]   run a task's cases\neval:compare --task <task> --id <id>                             compare two variants",
    },
    { match: "^pnpm .*ai:spend", stdout: "Local work has used $38.12 of $100.00 this month." },
    {
      match: "^pnpm .*eval:run.*--help",
      stdout:
        "eval:run --task <task> --model <id> [--case <id>] [--runs <n>] [--fresh] [--failed] [--saved]\nPrints a forecast, then runs. extract-exam-blueprint: 47 cases, about $0.65 each.",
    },
    {
      match: "^pnpm .*eval:run.*--saved",
      stdout:
        "extract-exam-blueprint · google/gemini-3.8-flash: 46/46 scored, average 9.61, $660 per 1k runs",
    },
    {
      match: "^pnpm .*eval:run.*--(case|failed|limit)",
      stdout:
        "Forecast: $0.65 a case\nEvery case ran and scored as its saved runs did. Total spent: $0.65 a case",
    },
    {
      match: "^pnpm .*eval:run",
      stdout:
        "Forecast: 47 cases, $30.55\n47 of 47 cases ran. Average 9.62 (was 9.61). Total spent: $30.11",
    },
  ],
};
