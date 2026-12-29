import "server-only";
import { db } from "@zoonk/db";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { DEFAULT_REMINDER_TIME, type StudyReminderView } from "../study-reminder-contract";
import { getReminderPhone } from "./reminder-phone";
import { isReminderQuiet } from "./reminder-quiet";

type ReminderUser = { email: string; id: string; isAnonymous?: boolean | null };

export async function findLastStudyDate(userId: string): Promise<Date | null> {
  const day = await db.query.dailyProgress.findFirst({
    columns: { date: true },
    orderBy: { date: "desc" },
    where: { ...LEARNING_DAY_WHERE, userId },
  });

  return day?.date ?? null;
}

export async function findStudyReminderView({
  now,
  user,
}: {
  now: Date;
  user: ReminderUser;
}): Promise<StudyReminderView> {
  const [reminder, timeZone, lastStudyDate] = await Promise.all([
    db.query.studyReminders.findFirst({
      where: { userId: user.id },
      with: { pushSession: { columns: { expiresAt: true } } },
    }),
    getLearnerTimeZone({ userId: user.id }),
    findLastStudyDate(user.id),
  ]);

  const emailOn = Boolean(reminder?.emailOn && !user.isAnonymous);
  const phone = getReminderPhone({ now, reminder });
  const pushOn = Boolean(reminder?.pushOn && phone);

  return {
    email: { address: user.isAnonymous ? null : user.email, on: emailOn },
    push: { on: pushOn, phone },
    quiet:
      (emailOn || pushOn) &&
      isReminderQuiet({ enabledAt: reminder?.enabledAt ?? null, lastStudyDate, now, timeZone }),
    time: reminder?.time ?? DEFAULT_REMINDER_TIME,
    timeZone,
  };
}
