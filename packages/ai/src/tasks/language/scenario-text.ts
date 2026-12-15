import { mapJsonStrings } from "@zoonk/utils/json";
import { scenarioSchema } from "./_utils/scenario-schema";
import { type GenerateConversationScenarioSchema } from "./conversation-scenario";
import { findPlainTextProblems, repairPlainText } from "./learner-text";

export function checkScenarioText({
  characterBrief,
  ...shown
}: GenerateConversationScenarioSchema) {
  const repaired = scenarioSchema
    .omit({ characterBrief: true })
    .parse(mapJsonStrings(shown, repairPlainText));

  const remaining = findPlainTextProblems(repaired);

  return {
    problems: findPlainTextProblems(shown),
    remaining,
    scenario: { ...repaired, characterBrief },
  };
}
