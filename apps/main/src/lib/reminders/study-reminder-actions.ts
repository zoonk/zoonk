"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { claimStudyReminderOffer } from "@zoonk/core/reminders/claim-study-reminder-offer";
import {
  studyReminderOfferClaimSchema,
  studyReminderUpdateSchema,
} from "@zoonk/core/reminders/study-reminder-contract";
import { updateStudyReminder } from "@zoonk/core/reminders/update-study-reminder";

export async function claimStudyReminderOfferAction(input: unknown): Promise<boolean> {
  const parsed = studyReminderOfferClaimSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("claimStudyReminderOfferAction", parsed.error);
    return false;
  }

  const result = await claimStudyReminderOffer(parsed.data);
  return result.status === "ready" && result.claimed;
}

export async function updateStudyReminderAction(input: unknown): Promise<boolean> {
  const parsed = studyReminderUpdateSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("updateStudyReminderAction", parsed.error);
    return false;
  }

  const result = await updateStudyReminder(parsed.data);
  return result.status === "updated";
}
