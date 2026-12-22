"use server";

import { dismissGoalUploadRequest } from "@zoonk/core/library/sources/goal-upload-request";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const goalIdSchema = uuidSchema();

export async function dismissUploadRequestAction(goalId: string): Promise<boolean> {
  const parsed = goalIdSchema.safeParse(goalId);

  if (!parsed.success) {
    await logRefusedInput("dismissUploadRequestAction", parsed.error);
    return false;
  }

  const { data: result, error } = await safeAsync(() =>
    dismissGoalUploadRequest({ goalId: parsed.data }),
  );

  if (error) {
    reportFailure("Failed to dismiss an upload request", {
      error,
      key: "dismissUploadRequestAction",
    });

    return false;
  }

  return result.status === "dismissed";
}
