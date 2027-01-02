import { type Task, type TaskCodeChecks } from "@/lib/types";
import { usesAny } from "@/lib/words";
import { type BrandAnswer, findPathFlaws } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { type WriteTeamPathParams, writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { collectJsonStrings } from "@zoonk/utils/json";
import { checkBrandPath } from "../_fixtures/check-brand-path";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES, type TeamPathExpected } from "./test-cases";

const checkPath: TaskCodeChecks<TeamPathExpected> = (run) => {
  const checked = checkBrandPath({
    ...run,
    findFlaws: ({ lessons }) =>
      findPathFlaws({ lessons, max: 10, min: run.testCase.expected?.atLeast ?? 2 }),
  });

  const text = collectJsonStrings(JSON.parse(run.output)).join("\n");
  const says = run.testCase.expected?.says ?? [];

  const missing = says.filter((words) => !usesAny(text, words));

  return {
    ...checked,
    passed: checked.passed + says.length - missing.length,
    problems: [...checked.problems, ...missing.map(([word]) => `Never says "${word}"`)],
    total: checked.total + says.length,
  };
};

const CRITERIA = [
  {
    expectations:
      "Notice a rule, an amount, a time, a place, a person or an exception the pages give for this need and no lesson teaches, and one the path makes up or words as the company's.",
    id: "trueToPages",
    label: "Teaches how this company does it",
  },
  {
    expectations:
      "Read the lessons in order as someone new on the team. Notice a step they'd still be missing at the end, a lesson they don't need, two that teach the same move, and one for someone doing this at home.",
    id: "solvesNeed",
    label: "Gets the job done",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeTeamPathTask: Task<WriteTeamPathParams, BrandAnswer, TeamPathExpected> = {
  codeChecks: checkPath,
  criteria: CRITERIA,
  description: "Write the lessons that teach a company's own people to do something its way",
  generate: writeTeamPath,
  id: "write-team-path",
  latencyBudget: { p50: 8, p95: 14 },
  name: "Write a team's lessons",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Everyone on one company's team",
    reason: "Every lesson paid for after it follows this list, and a missed rule is never taught",
    waits: "The person who asked watches the titles arrive",
  },
  testCases: TEST_CASES,
};
