"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { giveContractOutcome } from "@/lib/contracts/contract-outcome";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { giveTeamsPlan } from "@zoonk/core/teams/staff/give-teams-plan";
import { parseFormField } from "@zoonk/utils/form";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { revalidatePath } from "next/cache";

export async function givePlanAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await giveTeamsPlan({
    approval: readApproval(formData),
    organizationId: parseFormField(formData, "ownerId") ?? "",
    sent: parseJsonOrNull(parseFormField(formData, "contract") ?? ""),
  });

  // What only Teams asks of a contract is said in its own words.
  const outcome =
    result.status === "invalid"
      ? { approval: null, error: result.message }
      : giveContractOutcome(result);

  if (!outcome.approval && !outcome.error) {
    revalidatePath("/teams", "layout");
  }

  return outcome;
}
