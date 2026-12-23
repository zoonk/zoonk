import { type StudyReminderPush } from "@/lib/openapi/schemas/events";
import { hasFirebaseServiceAccount, sendFirebaseMessage } from "@zoonk/auth/google/service-account";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getEnvironment } from "@zoonk/utils/environment";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type PushOutcome, classifyFcmAnswer } from "./push-outcome";
import { type ReminderText } from "./reminder-copy";
import { reportUndeliveredReminder } from "./report-undelivered";

/** The Android app registers a Firebase Installation ID, which FCM v1 targets as `fid`. */
export async function sendFcmReminder({
  expiresAt,
  fid,
  goalId,
  text,
}: {
  expiresAt: Date;
  fid: string;
  goalId: string;
  text: ReminderText;
}): Promise<PushOutcome> {
  if (!hasFirebaseServiceAccount()) {
    if (getEnvironment() === "production") {
      reportFailure("FCM isn't configured, so Android study reminders aren't sent");
    }

    return { status: "skipped" };
  }

  const ttlSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / MS_PER_SECOND));

  const { data: response, error } = await safeAsync(() =>
    sendFirebaseMessage({
      android: {
        notification: { channel_id: "study_reminders", tag: "study-reminder" },
        ttl: `${ttlSeconds}s`,
      },
      data: { goalId, type: "study_reminder" } satisfies StudyReminderPush,
      fid,
      notification: text,
    }),
  );

  if (error) {
    reportUndeliveredReminder({ error, failure: "errored", provider: "fcm" });
    return { status: "unknown" };
  }

  await response.body?.cancel();

  const outcome = classifyFcmAnswer({
    retryAfter: response.headers.get("Retry-After"),
    status: response.status,
  });

  if (outcome.status === "unknown") {
    reportUndeliveredReminder({ failure: "refused", provider: "fcm", status: response.status });
  }

  return outcome;
}
