import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { readPartNumbers } from "@zoonk/core/library/exams/read-part-numbers";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { type BlueprintReading } from "./extract-blueprint-step";

export async function readPartNumbersStep({
  analytics,
  background,
  exam,
  reading,
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  background: boolean;
  exam: string;
  reading: BlueprintReading;
  sourceIds: string[];
}): Promise<BlueprintReading> {
  "use step";

  const content = await readPartNumbers({
    analytics,
    content: reading.content,
    exam,
    serviceTier: chooseServiceTier({ wait: background ? "later" : "learner" }),
    sourceIds,
  });

  return { ...reading, content };
}
