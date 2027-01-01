"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { resetExamSkillGraphForAdmin } from "@zoonk/core/library/curriculum/exam-skill-graph-reset";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function resetExamSkillGraphAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const examBlueprintId = parseFormField(formData, "examBlueprintId") ?? "";

  const result = await resetExamSkillGraphForAdmin({
    approval: readApproval(formData),
    examBlueprintId,
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "reset") {
    return { approval: null, error: "This exam has no skill graph to reset." };
  }

  revalidatePath(`/exams/jobs/${examBlueprintId}`);
  return { approval: null, error: null };
}
