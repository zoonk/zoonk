import { mapJsonStrings } from "@zoonk/utils/json";
import { z } from "zod";
import { hintPairsSchema, mockScenarioSchema } from "./_utils/scenario-schema";
import { type GenerateConversationScenarioSchema } from "./conversation-scenario";
import { findPlainTextProblems, repairPlainText } from "./learner-text";

export function checkScenarioText({
  characterBrief,
  ...shown
}: Omit<GenerateConversationScenarioSchema, "characterBrief"> & {
  characterBrief?: string;
  objectives?: z.infer<typeof mockScenarioSchema>["objectives"];
}) {
  const repaired = mockScenarioSchema
    .partial({ objectives: true })
    .extend({ hintPairs: hintPairsSchema.optional(), hints: z.array(z.string()) })
    .parse(mapJsonStrings(shown, repairPlainText));

  const remaining = findPlainTextProblems(repaired);

  return {
    problems: findPlainTextProblems(shown),
    remaining,
    scenario: { ...repaired, ...(characterBrief !== undefined && { characterBrief }) },
  };
}
