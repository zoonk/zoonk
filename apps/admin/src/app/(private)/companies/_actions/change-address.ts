"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { nameBrandPage } from "@zoonk/core/brands/pages/name-page";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

const PROBLEMS = {
  forbidden: "Only platform admins can change an address.",
  lookalike: "It looks the same as another company's address.",
  notFound: "This page doesn't exist anymore.",
  reserved: "Use lowercase letters, numbers and dashes, and none of Zoonk's own names.",
  taken: "Another company has this address.",
  unauthorized: "Only platform admins can change an address.",
} as const;

export async function changeAddressAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const organizationId = parseFormField(formData, "organizationId");
  const slug = parseFormField(formData, "slug")?.trim().toLowerCase();

  if (!isUuid(organizationId) || !slug) {
    return { approval: null, error: PROBLEMS.reserved };
  }

  const result = await nameBrandPage({ approval: readApproval(formData), organizationId, slug });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "named") {
    return { approval: null, error: PROBLEMS[result.status] };
  }

  revalidatePath("/companies");
  return { approval: null, error: null };
}
