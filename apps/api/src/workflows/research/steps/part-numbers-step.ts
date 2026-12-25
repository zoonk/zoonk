import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type BlueprintReading } from "@zoonk/core/library/exams/extract-blueprint";
import { readPartNumbers } from "@zoonk/core/library/exams/read-part-numbers";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";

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
