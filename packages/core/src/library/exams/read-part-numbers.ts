import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { findPartNumbers } from "@zoonk/ai/tasks/research/find-part-numbers";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type BlueprintContent } from "./blueprint-contract";
import { applyPartNumbers, listPartPairs } from "./part-numbers";

/** A subject's questions and points in each counted part that tests it, read from the reading's documents. */
export async function readPartNumbers({
  analytics,
  content,
  exam,
  serviceTier,
  sourceIds,
}: {
  analytics?: AiGenerationContext;
  content: BlueprintContent;
  exam: string;
  serviceTier?: ServiceTier;
  sourceIds: string[];
}): Promise<BlueprintContent> {
  const pairs = listPartPairs(content);

  if (pairs.length === 0) {
    return content;
  }

  const documents = await loadSourceDocuments(sourceIds);
  const { data } = await findPartNumbers({ analytics, documents, exam, pairs, serviceTier });

  return applyPartNumbers({
    content,
    documents: documents.map((document) => ({ sourceId: document.id, text: document.text })),
    findings: data,
  });
}
