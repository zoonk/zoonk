"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { banUserForAdmin } from "@zoonk/core/staff/user-account-writes";
import { parseFormField } from "@zoonk/utils/form";
import { userWriteOutcome } from "./user-write-outcome";

export async function banUserAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const reason = parseFormField(formData, "reason") || null;
  const expiresRaw = parseFormField(formData, "expires");
  const expiresAt = expiresRaw ? new Date(expiresRaw) : null;

  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    return { approval: null, error: "Pick a valid end date, or leave it empty." };
  }

  const result = await banUserForAdmin({
    approval: readApproval(formData),
    expiresAt,
    reason,
    userId,
  });

  return userWriteOutcome({ result, userId });
}
