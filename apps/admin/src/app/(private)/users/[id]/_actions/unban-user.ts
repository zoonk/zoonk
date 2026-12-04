"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { unbanUserForAdmin } from "@zoonk/core/staff/user-account-writes";
import { parseFormField } from "@zoonk/utils/form";
import { userWriteOutcome } from "./user-write-outcome";

export async function unbanUserAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const result = await unbanUserForAdmin({ approval: readApproval(formData), userId });

  return userWriteOutcome({ result, userId });
}
