"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { changeContentLimit } from "@zoonk/core/schools/staff/content-use";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

/** An empty field goes back to the usual amount. */
export async function changeContentLimitAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const typed = parseFormField(formData, "usd")?.trim();

  const result = await changeContentLimit({
    approval: readApproval(formData),
    contractId: parseFormField(formData, "contractId") ?? "",
    usd: typed ? Number(typed) : null,
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/schools", "layout");
  return { approval: null, error: changeContractError(result) };
}
