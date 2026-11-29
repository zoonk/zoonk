import { type ExamIdentity, getSharedExamNotice } from "@zoonk/core/library/exams/exam-identity";

export async function loadBlueprintNoticeStep(
  examBlueprintId: string,
): Promise<{ identity: ExamIdentity; sourceIds: string[] } | null> {
  "use step";

  return getSharedExamNotice(examBlueprintId);
}
