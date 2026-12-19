"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { unsubscribeNewsletterForAdmin } from "@zoonk/core/newsletter/unsubscribe-newsletter-for-admin";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function unsubscribeNewsletterAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await unsubscribeNewsletterForAdmin({
    approval: readApproval(formData),
    subscriberId: parseFormField(formData, "subscriberId") ?? "",
  });

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "notFound") {
    revalidatePath("/newsletter");

    return {
      approval: null,
      error: "This address is gone from the newsletter. The list now shows it as it is.",
    };
  }

  if (result.status !== "ready") {
    return { approval: null, error: "Only platform admins can unsubscribe an address." };
  }

  revalidatePath("/newsletter");
  return { approval: null, error: null };
}
