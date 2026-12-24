"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { endTeamsPlan } from "@zoonk/core/teams/staff/give-teams-plan";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function endPlanAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await endTeamsPlan({
    approval: readApproval(formData),
    contractId: parseFormField(formData, "contractId") ?? "",
    lastDay: parseFormField(formData, "lastDay") ?? "",
    organizationId: parseFormField(formData, "companyId") ?? "",
    why: parseFormField(formData, "why") ?? "",
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/teams", "layout");
  return { approval: null, error: changeContractError(result) };
}
