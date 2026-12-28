import "server-only";
import { holdOutcome } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { type ClearBirthYearResult } from "@zoonk/core/staff/clear-birth-year";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { type UserAccountWriteResult } from "@zoonk/core/staff/user-account-writes";
import { revalidatePath } from "next/cache";

const ERRORS = {
  adminProtected: "Admins can't get a ban that expires or be unbanned here.",
  endPassed: "Pick an end date in the future, or leave it empty.",
  forbidden: "Your account can't make this change. Log in again as staff.",
  notFound: "This person no longer exists. Reload the page.",
  notGiven: "There's no year to clear. Reload the page.",
  published: "Their page is published, so the year they gave stays.",
  storeManaged: "Their plan is managed by a store or Stripe, so change it there.",
  unauthorized: "Your session ended. Log in again.",
} as const;

/** What the user page's dialog shows for an account write, and the pages it refreshes. */
export function userWriteOutcome({
  paths = [],
  result,
  userId,
}: {
  paths?: string[];
  result: ClearBirthYearResult | UserAccountWriteResult | { status: "storeManaged" };
  userId: string;
}): StaffWriteOutcome {
  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "done") {
    return { approval: null, error: ERRORS[result.status] };
  }

  for (const path of [`/users/${userId}`, ...paths]) {
    revalidatePath(path);
  }

  return { approval: null, error: null };
}
