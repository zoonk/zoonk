"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { undoHandover } from "@zoonk/core/brands/pages/handovers";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export async function undoHandoverAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const disputeId = parseFormField(formData, "disputeId");

  if (!isUuid(disputeId)) {
    return { approval: null, error: "This dispute doesn't exist." };
  }

  const result = await undoHandover({ approval: readApproval(formData), disputeId });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "forbidden" || result.status === "unauthorized") {
    return { approval: null, error: "Only platform admins can undo this." };
  }

  revalidatePath("/page-disputes");

  return {
    approval: null,
    error: result.status === "undone" ? null : "This can't be undone anymore.",
  };
}
