"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { banUserForAdmin } from "@zoonk/core/staff/user-account-writes";
import { parseFormField } from "@zoonk/utils/form";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { userWriteOutcome } from "./user-write-outcome";

export async function banUserAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const reason = parseFormField(formData, "reason") || null;
  const expiresRaw = parseFormField(formData, "expires");
  const endDay = expiresRaw ? new Date(expiresRaw) : null;

  if (endDay && Number.isNaN(endDay.getTime())) {
    return { approval: null, error: "Pick a valid end date, or leave it empty." };
  }

  const expiresAt =
    endDay && getStartOfLocalDay({ localDate: endDay, timeZone: await getAdminTimeZone() });

  const result = await banUserForAdmin({
    approval: readApproval(formData),
    expiresAt,
    reason,
    userId,
  });

  return userWriteOutcome({ result, userId });
}
