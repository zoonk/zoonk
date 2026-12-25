"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { db, matching, tables } from "@zoonk/db";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export async function markAnalyticsRemovedAction(formData: FormData) {
  await assertAdmin();

  const deletionId = parseFormField(formData, "deletionId");

  if (!isUuid(deletionId)) {
    throw new Error("Invalid account deletion");
  }

  await db
    .update(tables.accountDeletions)
    .set({ analyticsRemovedAt: new Date() })
    .where(matching.accountDeletions({ analyticsRemovedAt: { isNull: true }, id: deletionId }));

  revalidatePath("/account-deletions");
}
