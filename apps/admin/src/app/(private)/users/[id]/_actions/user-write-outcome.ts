import "server-only";
import { holdOutcome, isStaffWriteHold } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { type UserAccountWriteResult } from "@zoonk/core/staff/user-account-writes";
import { revalidatePath } from "next/cache";

const ERRORS = {
  forbidden: "You can't do this to this person. An admin can't get a ban that expires.",
  notFound: "This person no longer exists. Reload the page.",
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
  result: UserAccountWriteResult | { status: "storeManaged" };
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
