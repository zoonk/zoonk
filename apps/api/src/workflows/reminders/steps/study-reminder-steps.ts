import { sendApnsReminder } from "@/lib/reminders/apns";
import { sendFcmReminder } from "@/lib/reminders/fcm";
import { type PushOutcome } from "@/lib/reminders/push-outcome";
import { loadReminderWords, writeReminderText } from "@/lib/reminders/reminder-copy";
import { type EmailOutcome, sendReminderEmail } from "@/lib/reminders/reminder-email";
import { clearStudyReminderPhone } from "@zoonk/core/reminders/clear-study-reminder-phone";
import {
  type ReminderClaim,
  claimStudyReminder,
  readStudyReminderDelivery,
} from "@zoonk/core/reminders/send-study-reminders";
import { RetryableError } from "workflow";

export async function claimStudyReminderStep(userId: string) {
  "use step";

  return claimStudyReminder({ now: new Date(), userId });
}

type DeliveryInput = { claim: ReminderClaim; userId: string };

export async function sendStudyReminderEmailStep({
  claim,
  userId,
}: DeliveryInput): Promise<EmailOutcome | "notNeeded"> {
  "use step";

  const delivery = await readStudyReminderDelivery({
    channel: "email",
    claim,
    now: new Date(),
    userId,
  });

  if (delivery?.channel !== "email") {
    return "notNeeded";
  }

  const words = await loadReminderWords(delivery.locale);

  return sendReminderEmail({
    address: delivery.address,
    goalId: delivery.message.goalId,
    locale: delivery.locale,
    text: writeReminderText({ message: delivery.message, words }),
    unsubscribeToken: delivery.unsubscribeToken,
    words: words.email,
  });
}

export async function sendStudyReminderPushStep({
  claim,
  userId,
}: DeliveryInput): Promise<Exclude<PushOutcome["status"], "retry"> | "notNeeded"> {
  "use step";

  const delivery = await readStudyReminderDelivery({
    channel: "push",
    claim,
    now: new Date(),
    userId,
  });

  if (delivery?.channel !== "push") {
    return "notNeeded";
  }

  const words = await loadReminderWords(delivery.locale);
  const text = writeReminderText({ message: delivery.message, words });
  const reminder = { expiresAt: delivery.expiresAt, goalId: delivery.message.goalId, text };

  const outcome =
    delivery.platform === "ios"
      ? await sendApnsReminder({ ...reminder, token: delivery.token })
      : await sendFcmReminder({ ...reminder, fid: delivery.token });

  if (outcome.status === "gone") {
    await clearStudyReminderPhone({ token: delivery.token, userId });
  }

  if (outcome.status === "retry") {
    // oxlint-disable-next-line zoonk/no-custom-retry -- The push service said it didn't deliver and asked us to wait; past the claimed window the retry sends nothing.
    throw new RetryableError("Push service asked to retry the study reminder", {
      retryAfter: new Date(Date.now() + outcome.retryAfterMs),
    });
  }

  return outcome.status;
}
