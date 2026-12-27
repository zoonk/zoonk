"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { openSchoolCustomer } from "@zoonk/core/schools/staff/open-customer";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const PROBLEMS = {
  changed: "Somebody opened one of these a moment ago. Try again.",
  forbidden: "Only platform admins can add a school.",
  invalid: "Pick a school, or write its name and country.",
  unauthorized: "Only platform admins can add a school.",
} as const;

export async function openSchoolAction(
  formData: FormData,
): Promise<StaffWriteOutcome & { schoolId: string | null }> {
  await assertAdmin();

  const result = await openSchoolCustomer({
    approval: readApproval(formData),
    sent: {
      isNetwork: formData.has("isNetwork"),
      name: parseFormField(formData, "name") || null,
      officialSchoolIds: formData.getAll("officialSchoolId"),
      place: parseFormField(formData, "place") || null,
      requestId: parseFormField(formData, "requestId") || null,
      timeZone: parseFormField(formData, "timeZone"),
    },
  });

  if (isStaffWriteHold(result)) {
    return { ...holdOutcome(result), schoolId: null };
  }

  if (result.status === "inAnotherNetwork") {
    return {
      approval: null,
      error: `Already in another network: ${result.names.join(", ")}.`,
      schoolId: null,
    };
  }

  if (result.status !== "opened") {
    return { approval: null, error: PROBLEMS[result.status], schoolId: null };
  }

  revalidatePath("/schools");
  return { approval: null, error: null, schoolId: result.schoolId };
}
