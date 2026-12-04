"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { changePlanForAdmin } from "@zoonk/core/staff/user-account-writes";
import { parseFormField } from "@zoonk/utils/form";
import { isSubscriptionPlanName } from "@zoonk/utils/subscription";
import { userWriteOutcome } from "./user-write-outcome";

export async function changePlanAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const plan = parseFormField(formData, "plan");

  if (!(plan && isSubscriptionPlanName(plan))) {
    return { approval: null, error: "Invalid plan." };
  }

  const result = await changePlanForAdmin({ approval: readApproval(formData), plan, userId });

  return userWriteOutcome({ result, userId });
}
