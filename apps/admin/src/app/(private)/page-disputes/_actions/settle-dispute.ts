"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { settleClaimDispute } from "@zoonk/core/brands/pages/claim-disputes";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export async function settleDisputeAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const disputeId = parseFormField(formData, "disputeId");
  const outcome = parseFormField(formData, "outcome");

  if (!isUuid(disputeId) || (outcome !== "granted" && outcome !== "kept")) {
    return { approval: null, error: "This dispute doesn't exist." };
  }

  const result = await settleClaimDispute({ approval: readApproval(formData), disputeId, outcome });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "forbidden" || result.status === "unauthorized") {
    return { approval: null, error: "Only platform admins can settle a dispute." };
  }

  revalidatePath("/page-disputes");

  return {
    approval: null,
    error: result.status === "settled" ? null : "Someone settled this one already.",
  };
}
