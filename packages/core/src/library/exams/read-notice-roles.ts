import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ExamRoles, findExamRoles } from "@zoonk/ai/tasks/research/find-exam-roles";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { findSharedName } from "./notice-jobs";

export type NoticeRoles = ExamRoles & {
  /**
   * The notice's own name for the role asked for, or for its only job when none was. A job asked for
   * alone is named without its specialties, and names with nothing in common leave it as it was asked.
   */
  role: string | null;
  /** The version of the notice they were read from. */
  sourceHash: string | null;
};

/**
 * Internal workflow bridge. The roles a notice has for the exam, and which of them is the one asked
 * for; only its jobs when `role` is null.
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
  role: string | null;
  sourceIds: string[];
}): Promise<NoticeRoles> {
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

  return {
    ...data,
    role: findSharedName(role ? data.asked : data.roles) ?? role,
    sourceHash: documents[0]?.contentHash ?? null,
  };
}
