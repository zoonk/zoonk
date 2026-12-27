"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { extendTrial } from "@zoonk/core/schools/staff/extend-trial";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function extendTrialAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await extendTrial({
    approval: readApproval(formData),
    contractId: parseFormField(formData, "contractId") ?? "",
    lastDay: parseFormField(formData, "lastDay") ?? "",
    schoolId: parseFormField(formData, "schoolId") ?? "",
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/schools", "layout");
  return { approval: null, error: changeContractError(result) };
}
