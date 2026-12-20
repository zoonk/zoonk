import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { findDomainShares } from "@zoonk/ai/tasks/research/find-domain-shares";
import { logWarning } from "@zoonk/utils/logger";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type BlueprintContent } from "./blueprint-contract";
import { applyDomainShares, listShareSubjects } from "./domain-shares";

/**
 * Each heading's official share of its subject or scored part, read from the reading's own
 * documents. Copied from the text when it's readable, which the shares' check compares with.
 * Shares the check can't keep are only logged: the plan is sized without them, and a page's layout
 * (a table's counts printed apart from its names) can make them uncheckable for good.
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
}): Promise<BlueprintContent> {
  const subjects = listShareSubjects(original);

  if (subjects.length === 0) {
    return original;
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

  if (unkept.length > 0) {
    logWarning("[domain-shares] Shares the read named failed their checks:", unkept);
  }

  return content;
}
