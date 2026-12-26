import "server-only";
import { type StudyReminder, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getStudyReminderCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getSession } from "../users/get-session";
import { isQuarterHour } from "./_utils/quarter-hour";
import { getReminderPhone } from "./_utils/reminder-phone";
import { findStudyReminderView } from "./_utils/study-reminder-view";
import {
  DEFAULT_REMINDER_TIME,
  type StudyReminderUpdateInput,
  type StudyReminderView,
} from "./study-reminder-contract";

export type StudyReminderUpdateResult =
  | { reminder: StudyReminderView; status: "updated" }
  | { status: "accountRequired" | "phoneRequired" | "timeNotOnQuarterHour" | "unauthorized" };

function turnsChannelOn({
  current,
  input,
}: {
  current: StudyReminder | undefined;
  input: StudyReminderUpdateInput;
}): boolean {
  return Boolean((input.emailOn && !current?.emailOn) || (input.pushOn && !current?.pushOn));
}

function getReminderData({
  current,
  input,
  now,
}: {
  current: StudyReminder | undefined;
  input: StudyReminderUpdateInput;
  now: Date;
}) {
  return {
    ...(input.time !== undefined && { time: input.time }),
    ...(input.emailOn !== undefined && { emailOn: input.emailOn }),
    ...(input.pushOn !== undefined && { pushOn: input.pushOn }),
    ...(turnsChannelOn({ current, input }) && { enabledAt: now, locale: input.locale }),
  };
}

/** Another device can be in another language, so an edit there is no switch: `setMessageLanguage` saves one. */
function changesNothing(input: StudyReminderUpdateInput): boolean {
  return input.time === undefined && input.emailOn === undefined && input.pushOn === undefined;
}

/** Omitted fields keep their saved value; only a field the learner changed is sent. */
export async function updateStudyReminder(
  input: StudyReminderUpdateInput,
): Promise<StudyReminderUpdateResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (input.time !== undefined && !isQuarterHour(input.time)) {
    return { status: "timeNotOnQuarterHour" };
  }

  if (input.emailOn && session.user.isAnonymous) {
    return { status: "accountRequired" };
  }

  const userId = session.user.id;
  const now = new Date();

  const outcome = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.studyReminders.findFirst({
      where: { userId },
      with: { pushSession: { columns: { expiresAt: true } } },
    });

    if (input.pushOn && !getReminderPhone({ now, reminder: current })) {
      return unchanged("phoneRequired" as const);
    }

    if (changesNothing(input)) {
      return unchanged("updated" as const);
    }

    const data = getReminderData({ current, input, now });

    await tx
      .insert(tables.studyReminders)
      .values({ locale: input.locale, time: DEFAULT_REMINDER_TIME, ...data, userId })
      .onConflictDoUpdate({ set: data, target: tables.studyReminders.userId });

    return "updated" as const;
  });

  if (outcome === "phoneRequired") {
    return { status: outcome };
  }

  revalidateCacheTags([getStudyReminderCacheTag(userId)]);

  return { reminder: await findStudyReminderView({ now, user: session.user }), status: "updated" };
}
