import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { findNoticeDocuments } from "@zoonk/ai/tasks/research/find-notice-documents";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type ExamIdentity } from "./exam-identity";

/**
 * Internal workflow bridge. The notice of the exam's job first, then the documents read with it:
 * another job's notice read beside it would give its test and dates to this one.
 */
export async function keepNoticeSources({
  analytics,
  background,
  identity: { name, role },
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  background: boolean;
  identity: Pick<ExamIdentity, "name" | "role">;
  sourceIds: string[];
}): Promise<string[]> {
  if (sourceIds.length < 2) {
    return sourceIds;
  }

  const documents = await loadSourceDocuments(sourceIds, { preferText: true });

  const { data } = await findNoticeDocuments({
    analytics,
    documents,
    exam: name,
    role,
    serviceTier: chooseServiceTier({ wait: background ? "soon" : "learner" }),
  });

  const notice = data.notice === null ? undefined : documents[data.notice - 1];

  if (!notice) {
    return sourceIds;
  }

  const readWithIt = documents.filter(
    (document, index) => document !== notice && !data.others.includes(index + 1),
  );

  return [notice, ...readWithIt].map((document) => document.id);
}
