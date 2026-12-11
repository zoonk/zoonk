import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { findDomainShares } from "@zoonk/ai/tasks/research/find-domain-shares";
import { applyDomainShares, listShareSubjects } from "@zoonk/core/library/exams/domain-shares";
import { loadSourceDocuments } from "@zoonk/core/library/sources/load-source-documents";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { type BlueprintReading } from "./extract-blueprint-step";

/**
 * Each heading's official share of its subject or scored part, read from the reading's own
 * documents. Copied from the text when it's readable, which the shares' check compares with.
 * `unkept` says, by number and counts, why shares the read named for a subject or part weren't kept.
 */
export async function readDomainSharesStep({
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
}): Promise<{ reading: BlueprintReading; unkept: string[] }> {
  "use step";
  const subjects = listShareSubjects(reading.content);

  if (subjects.length === 0) {
    return { reading, unkept: [] };
  }

  const documents = await loadSourceDocuments(sourceIds, { preferText: true });

  const { data } = await findDomainShares({
    analytics,
    documents,
    exam,
    serviceTier: chooseServiceTier({ wait: background ? "later" : "learner" }),
    subjects,
  });

  const { content, unkept } = applyDomainShares({
    content: reading.content,
    documents: documents.map((document) => ({ sourceId: document.id, text: document.text })),
    findings: data,
  });

  return { reading: { ...reading, content }, unkept };
}
