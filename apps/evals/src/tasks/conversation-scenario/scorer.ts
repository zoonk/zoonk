import { type TaskCodeChecks } from "@/lib/types";
import { type GenerateConversationScenarioSchema } from "@zoonk/ai/tasks/language/conversation-scenario";
import { checkScenarioText } from "@zoonk/ai/tasks/language/scenario-text";

export const checkScenario = (({ output }) => {
  const { problems, remaining } = checkScenarioText(
    JSON.parse(output) as GenerateConversationScenarioSchema,
  );

  const cleanAsWritten = problems.length === 0;
  const usable = remaining.length === 0;

  return {
    blockingProblems: remaining,
    criteria: ["languages"],
    passed: Number(cleanAsWritten) + Number(usable),
    problems,
    total: 2,
  };
}) satisfies TaskCodeChecks;
