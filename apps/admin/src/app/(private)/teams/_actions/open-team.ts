"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { openTeamsCompany } from "@zoonk/core/teams/staff/open-teams-company";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const PROBLEMS = {
  forbidden: "Only platform admins can add a company.",
  invalid: "Write its name, its country and who will run it.",
  unauthorized: "Only platform admins can add a company.",
} as const;

export async function openTeamAction(
  formData: FormData,
): Promise<StaffWriteOutcome & { companyId: string | null }> {
  await assertAdmin();

  const result = await openTeamsCompany({
    approval: readApproval(formData),
    sent: {
      country: parseFormField(formData, "country"),
      language: parseFormField(formData, "language"),
      name: parseFormField(formData, "name"),
      ownerEmail: parseFormField(formData, "ownerEmail"),
      ownerName: parseFormField(formData, "ownerName"),
      requestId: parseFormField(formData, "requestId") || null,
      timeZone: parseFormField(formData, "timeZone"),
    },
  });

  if (isStaffWriteHold(result)) {
    return { ...holdOutcome(result), companyId: null };
  }

  if (result.status !== "opened") {
    return { approval: null, companyId: null, error: PROBLEMS[result.status] };
  }

  revalidatePath("/teams");
  return { approval: null, companyId: result.organizationId, error: null };
}
