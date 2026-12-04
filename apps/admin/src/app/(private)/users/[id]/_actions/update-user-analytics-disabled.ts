"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { setAnalyticsDisabledForAdmin } from "@zoonk/core/staff/user-account-writes";
import { parseFormField } from "@zoonk/utils/form";
import { userWriteOutcome } from "./user-write-outcome";

/** Stats and Home count only people with analytics on, so they refresh too. */
const ANALYTICS_PATHS = [
  "/",
  "/stats",
  "/stats/growth",
  "/stats/engagement",
  "/subscriptions",
  "/questions",
];

export async function updateUserAnalyticsDisabledAction(
  formData: FormData,
): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const userId = parseFormField(formData, "userId") ?? "";
  const value = parseFormField(formData, "analyticsDisabled");

  if (value !== "true" && value !== "false") {
    return { approval: null, error: "Invalid analytics setting." };
  }

  const result = await setAnalyticsDisabledForAdmin({
    analyticsDisabled: value === "true",
    approval: readApproval(formData),
    userId,
  });

  return userWriteOutcome({ paths: ANALYTICS_PATHS, result, userId });
}
