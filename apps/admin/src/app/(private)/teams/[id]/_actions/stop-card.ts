"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { changeContractError } from "@/lib/contracts/contract-outcome";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { stopTeamsCard } from "@zoonk/core/teams/staff/give-teams-plan";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function stopCardAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await stopTeamsCard({
    approval: readApproval(formData),
    organizationId: parseFormField(formData, "companyId") ?? "",
    startsOn: parseFormField(formData, "startsOn") ?? "",
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/teams", "layout");
  return { approval: null, error: changeContractError(result) };
}
