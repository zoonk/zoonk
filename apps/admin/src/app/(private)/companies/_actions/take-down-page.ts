"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { removeBrandPage } from "@zoonk/core/brands/pages/manage";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export async function takeDownPageAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const organizationId = parseFormField(formData, "organizationId");

  if (!isUuid(organizationId)) {
    return { approval: null, error: "This page doesn't exist." };
  }

  const result = await removeBrandPage({ approval: readApproval(formData), organizationId });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "removed") {
    return { approval: null, error: "Only platform admins can take a page down." };
  }

  revalidatePath("/companies");
  return { approval: null, error: null };
}
