"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { giveContractOutcome } from "@/lib/contracts/contract-outcome";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { giveSchoolPlan } from "@zoonk/core/schools/staff/give-school-plan";
import { parseFormField } from "@zoonk/utils/form";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { revalidatePath } from "next/cache";

export async function givePlanAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const outcome = giveContractOutcome(
    await giveSchoolPlan({
      approval: readApproval(formData),
      schoolId: parseFormField(formData, "ownerId") ?? "",
      sent: parseJsonOrNull(parseFormField(formData, "contract") ?? ""),
    }),
  );

  if (!outcome.approval && !outcome.error) {
    revalidatePath("/schools", "layout");
  }

  return outcome;
}
