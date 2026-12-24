import "server-only";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getStudyReminderCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getSession } from "../users/get-session";
import { canOfferReminder } from "./_utils/reminder-offer";
import {
  DEFAULT_REMINDER_TIME,
  type StudyReminderOfferClaimInput,
} from "./study-reminder-contract";

/** The offer shows once per learner: only the call that marks it shown gets `claimed: true`. */
export async function claimStudyReminderOffer(
  input: StudyReminderOfferClaimInput,
): Promise<{ claimed: boolean; status: "ready" } | { status: "unauthorized" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const claimed = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.orm.public.StudyReminder.where({ userId })
      .include("pushSession", (pushSession) => pushSession.select("expiresAt"))
      .first();

    const offeredAt = new Date();

    if (!canOfferReminder({ now: offeredAt, reminder: current })) {
      return unchanged(false);
    }

    await tx.orm.public.StudyReminder.upsert({
      conflictOn: ["userId"],
      create: { locale: input.locale, offeredAt, time: DEFAULT_REMINDER_TIME, userId },
      update: { locale: input.locale, offeredAt },
    });

    return true;
  });

  if (claimed) {
    revalidateCacheTags([getStudyReminderCacheTag(userId)]);
  }

  return { claimed, status: "ready" };
}
