import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { findPartNumbers } from "@zoonk/ai/tasks/research/find-part-numbers";
import { applyPartNumbers, listPartPairs } from "@zoonk/core/library/exams/part-numbers";
import { loadSourceDocuments } from "@zoonk/core/library/sources/load-source-documents";
import { logError } from "@zoonk/utils/logger";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { type BlueprintReading } from "./extract-blueprint-step";

/** A subject's questions and points in each counted part that tests it, read from the reading's documents. */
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
  const pairs = listPartPairs(reading.content);

  if (pairs.length === 0) {
    return reading;
  }

  const documents = await loadSourceDocuments(sourceIds);

  const { data } = await findPartNumbers({
    analytics,
    documents,
    exam,
    pairs,
    serviceTier: chooseServiceTier({ wait: background ? "later" : "learner" }),
  });

  const content = applyPartNumbers({
    content: reading.content,
    documents: documents.map((document) => ({ sourceId: document.id, text: document.text })),
    findings: data,
  });

  return { ...reading, content };
}

export async function logPartNumbersFailureStep(failure: {
  error: string;
  exam: string;
  sourceIds: string[];
}): Promise<void> {
  "use step";

  logError("[readExamBlueprint] Could not read the numbers of subjects in several parts:", failure);
}
