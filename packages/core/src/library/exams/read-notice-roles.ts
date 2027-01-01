import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ExamRoles, findExamRoles } from "@zoonk/ai/tasks/research/find-exam-roles";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";

/**
 * Internal workflow bridge. The roles a notice has for the exam, and which of them is the one asked
 * for. `sourceHash` is the version of the notice they were read from.
 */
export async function readNoticeRoles({
  analytics,
  background,
  confirm,
  exam,
  role,
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  background: boolean;
  confirm?: boolean;
  exam: string;
  role: string;
  sourceIds: string[];
}): Promise<ExamRoles & { sourceHash: string | null }> {
  const documents = await loadSourceDocuments(sourceIds, { preferText: true });

  const { data } = await findExamRoles({
    analytics,
    confirm,
    documents,
    exam,
    role,
    // Flex can queue past this read's deadline.
    serviceTier: chooseServiceTier({ wait: background ? "soon" : "learner" }),
  });

  return { ...data, sourceHash: documents[0]?.contentHash ?? null };
}
