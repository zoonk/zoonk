"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { requestProspectPages } from "@zoonk/core/brands/pages/request-page";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";
import { readWebsites } from "../read-websites";

/** `refused` are the addresses no page can be made for; the others are on their way. */
export async function addWebsitesAction(
  formData: FormData,
): Promise<StaffWriteOutcome & { refused: string[] }> {
  await assertAdmin();

  const result = await requestProspectPages({
    approval: readApproval(formData),
    locale: "en",
    websites: readWebsites(parseFormField(formData, "websites") ?? ""),
  });

  if (isStaffWriteHold(result)) {
    return { ...holdOutcome(result), refused: [] };
  }

  if (result.status !== "accepted") {
    return { approval: null, error: "Paste 1 to 50 websites.", refused: [] };
  }

  revalidatePath("/companies");

  const refused = result.pages.flatMap((page) =>
    page.status === "accepted" ? [] : [page.website],
  );

  return { approval: null, error: null, refused };
}
