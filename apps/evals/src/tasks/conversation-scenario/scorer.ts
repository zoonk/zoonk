import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { type GenerateConversationScenarioSchema } from "@zoonk/ai/tasks/language/conversation-scenario";
import { checkScenarioText } from "@zoonk/ai/tasks/language/scenario-text";

export const checkScenario: TaskCodeChecks = ({ output }) => {
  const { problems, remaining, scenario } = checkScenarioText(
    JSON.parse(output) as GenerateConversationScenarioSchema,
  );

  return {
    blockingProblems: remaining,
    criteria: ["languages"],
    judgedOutput: JSON.stringify(scenario),
    passed: problems.length === 0 ? 1 : 0,
    problems,
    total: 1,
  };
};

export const scoreScenario: TaskScorer = ({ criteria, output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkScenario({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });
