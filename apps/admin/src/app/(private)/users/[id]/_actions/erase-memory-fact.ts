"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { eraseMemoryFactForSupport } from "@zoonk/core/memory/erase-memory-fact";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function eraseMemoryFactAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const factId = parseFormField(formData, "factId") ?? "";
  const userId = parseFormField(formData, "userId") ?? "";

  const result = await eraseMemoryFactForSupport({ approval: readApproval(formData), factId });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "erased") {
    return { approval: null, error: "Could not erase this fact. Reload the page and try again." };
  }

  revalidatePath(`/users/${userId}`);
  return { approval: null, error: null };
}
