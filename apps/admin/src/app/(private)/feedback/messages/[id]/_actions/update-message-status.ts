"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { type AdminActionState } from "@/lib/use-admin-action-state";
import { FeedbackStatus, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

function parseStatus(value: string | null): FeedbackStatus | undefined {
  return Object.values(FeedbackStatus).find((status) => status === value);
}

export async function updateMessageStatusAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await assertAdmin();

  const submissionId = Date.now();
  const messageId = parseFormField(formData, "messageId");
  const status = parseStatus(parseFormField(formData, "status"));

  if (!isUuid(messageId) || !status) {
    return { error: "Invalid message or status.", submissionId };
  }

  const { error } = await safeAsync(() =>
    db
      .update(tables.feedback)
      .set({ status })
      .where(eq(tables.feedback.id, messageId))
      .returning()
      .then(foundRow),
  );

  if (error) {
    return { error: "Could not update the message. Please try again.", submissionId };
  }

  revalidatePath("/feedback/messages");
  revalidatePath(`/feedback/messages/${messageId}`);

  return { error: null, submissionId };
}
