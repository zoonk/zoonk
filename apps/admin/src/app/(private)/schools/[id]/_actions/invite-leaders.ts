"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { type InvitedLeader } from "@zoonk/core/schools/invitations/send-leader";
import { inviteSchoolLeaders } from "@zoonk/core/schools/staff/invite-leaders";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { revalidatePath } from "next/cache";

const PROBLEMS = {
  forbidden: "Only platform admins can invite somebody.",
  invalid: "Check the names and the emails.",
  unauthorized: "Only platform admins can invite somebody.",
} as const;

export type InviteOutcome = StaffWriteOutcome & { invited: InvitedLeader[]; skipped: number };

const NOBODY = { invited: [], skipped: 0 };

export async function inviteLeadersAction(formData: FormData): Promise<InviteOutcome> {
  await assertAdmin();

  const result = await inviteSchoolLeaders({
    approval: readApproval(formData),
    sent: parseJsonOrNull(parseFormField(formData, "people") ?? ""),
  });

  if (isStaffWriteHold(result)) {
    return { ...holdOutcome(result), ...NOBODY };
  }

  if (result.status !== "invited") {
    return { approval: null, error: PROBLEMS[result.status], ...NOBODY };
  }

  revalidatePath("/schools", "layout");

  return {
    approval: null,
    error:
      result.invited.length === 0
        ? "Somebody already runs it. They invite the rest themselves."
        : null,
    invited: result.invited,
    skipped: result.skipped.length,
  };
}
