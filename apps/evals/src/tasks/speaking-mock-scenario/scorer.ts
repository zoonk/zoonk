import { type TaskCodeChecks } from "@/lib/types";
import { toWords } from "@/lib/words";
import {
  type GenerateSpeakingMockScenarioParams,
  type generateSpeakingMockScenario,
} from "@zoonk/ai/tasks/language/speaking-mock-scenario";
import { checkScenario } from "../conversation-scenario/scorer";

export type SpeakingMockOutput = Awaited<ReturnType<typeof generateSpeakingMockScenario>>["data"];

/** How many lines the examiner has in each part. */
const PART_LINES = { ielts: [4, 1, 3], toefl: [7, 4] };

function opensWithFirstLine({ objectives, openingLine }: SpeakingMockOutput): boolean {
  const first = toWords(objectives[0]?.lines[0] ?? "").join(" ");
  return first !== "" && toWords(openingLine).join(" ").endsWith(first);
}

/** Code marks a part finished from these lines, so a missing one can't be judged only by a reader. */
export const checkMockScenario: TaskCodeChecks = (run) => {
  const text = checkScenario(run);
  const mock = JSON.parse(run.output) as SpeakingMockOutput;
  const { exam } = run.testCase.userInput as GenerateSpeakingMockScenarioParams;
  const counts = mock.objectives.map((part) => part.lines.length);

  const checks = [
    {
      passed: counts.join(", ") === PART_LINES[exam].join(", "),
      problem: `The parts have ${counts.join(", ")} lines, not ${PART_LINES[exam].join(", ")}.`,
    },
    {
      passed: opensWithFirstLine(mock),
      problem: "The opening line doesn't end with the script's first line.",
    },
  ];

  const failed = checks.filter((check) => !check.passed);

  return {
    ...text,
    criteria: [...text.criteria, ...(failed.length > 0 ? ["script"] : [])],
    passed: text.passed + checks.length - failed.length,
    problems: [...text.problems, ...failed.map((check) => check.problem)],
    total: text.total + checks.length,
  };
};
