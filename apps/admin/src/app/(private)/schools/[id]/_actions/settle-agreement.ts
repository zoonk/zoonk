"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { settleSchoolAgreement } from "@zoonk/core/schools/staff/confirm-school";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const PROBLEMS: Partial<Record<string, string>> = {
  alreadyConfirmed: "Another school was already confirmed for this official one.",
  forbidden: "Only platform admins can confirm a school.",
  notFound: "Somebody already answered this one.",
  unauthorized: "Only platform admins can confirm a school.",
};

export async function settleAgreementAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await settleSchoolAgreement({
    agreementId: parseFormField(formData, "agreementId") ?? "",
    approval: readApproval(formData),
    isTheirs: parseFormField(formData, "isTheirs") === "yes",
    note: parseFormField(formData, "note") || null,
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/schools", "layout");
  return { approval: null, error: PROBLEMS[result.status] ?? null };
}
