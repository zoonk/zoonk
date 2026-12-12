import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { findDomainShares } from "@zoonk/ai/tasks/research/find-domain-shares";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type BlueprintContent } from "./blueprint-contract";
import { applyDomainShares, listShareSubjects } from "./domain-shares";

/**
 * Each heading's official share of its subject or scored part, read from the reading's own
 * documents. Copied from the text when it's readable, which the shares' check compares with.
 * `unkept` says, by number and counts, why shares the read named for a subject or part weren't kept.
 */
export async function readDomainShares({
  analytics,
  background,
  exam,
  content: original,
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  background: boolean;
  exam: string;
  content: BlueprintContent;
  sourceIds: string[];
}): Promise<{ content: BlueprintContent; unkept: string[] }> {
  const subjects = listShareSubjects(original);

  if (subjects.length === 0) {
    return { content: original, unkept: [] };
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
    content: original,
    documents: documents.map((document) => ({ sourceId: document.id, text: document.text })),
    findings: data,
  });

  return { content, unkept };
}
