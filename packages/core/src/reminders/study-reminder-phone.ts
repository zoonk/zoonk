import { matching, tables } from "@zoonk/db";
import "server-only";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getStudyReminderCacheTag } from "../cache/tags";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getSession } from "../users/get-session";
import { getReminderPhone } from "./_utils/reminder-phone";
import { findStudyReminderView } from "./_utils/study-reminder-view";
import { NO_PHONE } from "./clear-study-reminder-phone";
import {
  DEFAULT_REMINDER_TIME,
  type StudyReminderPhoneInput,
  type StudyReminderView,
} from "./study-reminder-contract";

type PhoneResult = { reminder: StudyReminderView; status: "ready" } | { status: "unauthorized" };

/**
 * Makes this phone the one push goes to, or refreshes its token. A device token belongs to one
 * learner at a time, so another account signed in on it before loses it. A refresh keeps the
 * reminder's language, which the learner may have switched on another device since.
 */
export async function selectStudyReminderPhone(
  input: StudyReminderPhoneInput,
): Promise<PhoneResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const now = new Date();

  const phone = {
    pushLabel: input.label,
    pushPlatform: input.platform,
    pushSessionId: session.session.id,
    pushToken: input.token,
  };

  const previousOwners = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.studyReminders.findFirst({
      where: { userId },
      with: { pushSession: { columns: { expiresAt: true } } },
    });

    const owners = await tx
      .update(tables.studyReminders)
      .set(NO_PHONE)
      .where(matching.studyReminders({ pushToken: input.token, userId: { ne: userId } }))
      .returning({ userId: tables.studyReminders.userId });

    await tx
      .insert(tables.studyReminders)
      .values({ ...phone, locale: input.locale, time: DEFAULT_REMINDER_TIME, userId })
      .onConflictDoUpdate({
        set: {
          ...phone,
          ...(current?.pushSessionId !== session.session.id && { locale: input.locale }),
          ...(current?.pushOn &&
            !getReminderPhone({ now, reminder: current }) && { enabledAt: now }),
        },
        target: tables.studyReminders.userId,
      });

    return owners.map((owner) => owner.userId);
  });

  revalidateCacheTags([userId, ...previousOwners].map((id) => getStudyReminderCacheTag(id)));

  return { reminder: await findStudyReminderView({ now, user: session.user }), status: "ready" };
}
