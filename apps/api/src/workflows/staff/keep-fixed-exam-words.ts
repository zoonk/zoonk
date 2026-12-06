import { keepExamWordsWhole } from "../research/exam-words";

export async function keepFixedExamWords(examBlueprintId: string): Promise<void> {
  "use workflow";

  await keepExamWordsWhole({
    analytics: { contentScope: "shared" },
    examBlueprintId,
    wait: "later",
  });
}
