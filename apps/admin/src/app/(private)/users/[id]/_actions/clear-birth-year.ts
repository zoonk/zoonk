"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { clearBirthYearForAdmin } from "@zoonk/core/staff/clear-birth-year";
import { parseFormField } from "@zoonk/utils/form";
import { userWriteOutcome } from "./user-write-outcome";

export async function clearBirthYearAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const result = await clearBirthYearForAdmin({ approval: readApproval(formData), userId });

  return userWriteOutcome({ result, userId });
}
