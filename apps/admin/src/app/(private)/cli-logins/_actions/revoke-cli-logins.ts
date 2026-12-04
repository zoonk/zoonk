"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { revokeCliLoginsForAdmin } from "@zoonk/core/auth/revoke-cli-logins";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function revokeCliLoginsAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await revokeCliLoginsForAdmin({
    approval: readApproval(formData),
    userId: parseFormField(formData, "userId") ?? "",
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "notFound") {
    revalidatePath("/cli-logins");

    return {
      approval: null,
      error: "This person has no CLI logins left. The list now shows it as it is.",
    };
  }

  if (result.status !== "ready") {
    return { approval: null, error: "Only platform admins can revoke CLI access." };
  }

  revalidatePath("/cli-logins");
  return { approval: null, error: null };
}
