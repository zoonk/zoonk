"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { remakeBrandPage } from "@zoonk/core/brands/pages/remake-page";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export async function remakePageAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const organizationId = parseFormField(formData, "organizationId");

  if (!isUuid(organizationId)) {
    return { approval: null, error: "This page doesn't exist." };
  }

  const result = await remakeBrandPage({ approval: readApproval(formData), organizationId });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "notFound") {
    return { approval: null, error: "This page isn't up yet, so there's nothing to make again." };
  }

  if (result.status !== "started") {
    return { approval: null, error: "Only platform admins can make a page again." };
  }

  revalidatePath("/companies");
  return { approval: null, error: null };
}
