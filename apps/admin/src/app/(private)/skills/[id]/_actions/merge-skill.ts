"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { mergeSkillForAdmin } from "@zoonk/core/library/skills/merge-skill";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const ERRORS = {
  forbidden: "You can't merge skills.",
  invalid:
    "These skills can't be merged: they need the same language, country, audience and company, and no loop.",
  notFound: "That skill no longer exists. Search again.",
  unauthorized: "You can't merge skills.",
} as const;

export async function mergeSkillAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const duplicateId = parseFormField(formData, "duplicateId") ?? "";
  const survivorId = parseFormField(formData, "survivorId") ?? "";

  const result = await mergeSkillForAdmin({
    approval: readApproval(formData),
    duplicateId,
    survivorId,
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "merged") {
    return { approval: null, error: ERRORS[result.status] };
  }

  revalidatePath(`/skills/${duplicateId}`);
  revalidatePath(`/skills/${result.survivorId}`);

  return { approval: null, error: null };
}
