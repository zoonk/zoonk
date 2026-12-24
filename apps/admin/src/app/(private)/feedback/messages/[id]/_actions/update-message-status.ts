"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { FeedbackStatus, found, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

export type UpdateMessageStatusState = {
  error: string | null;
  status: "idle" | "error" | "success";
  submissionId: number;
};

function parseStatus(value: string | null): FeedbackStatus | undefined {
  return Object.values(FeedbackStatus).find((status) => status === value);
}

export async function updateMessageStatusAction(
  _previousState: UpdateMessageStatusState,
  formData: FormData,
): Promise<UpdateMessageStatusState> {
  await assertAdmin();

  const submissionId = Date.now();
  const messageId = parseFormField(formData, "messageId");
  const status = parseStatus(parseFormField(formData, "status"));

  if (!isUuid(messageId) || !status) {
    return { error: "Invalid message or status.", status: "error", submissionId };
  }

  const { error } = await safeAsync(() =>
    found(prisma.orm.public.Feedback.where({ id: messageId }).updateAll({ status })),
  );

  if (error) {
    return {
      error: "Could not update the message. Please try again.",
      status: "error",
      submissionId,
    };
  }

  revalidatePath("/feedback/messages");
  revalidatePath(`/feedback/messages/${messageId}`);

  return { error: null, status: "success", submissionId };
}
