import "server-only";
import { prisma } from "@zoonk/db";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { DEFAULT_REMINDER_TIME, type StudyReminderView } from "../study-reminder-contract";
import { getReminderPhone } from "./reminder-phone";
import { isReminderQuiet } from "./reminder-quiet";

type ReminderUser = { email: string; id: string; isAnonymous?: boolean | null };

export async function findLastStudyDate(userId: string): Promise<Date | null> {
  const day = await prisma.orm.public.DailyProgress.where(LEARNING_DAY_WHERE)
    .where({ userId })
    .orderBy((row) => row.date.desc())
    .select("date")
    .first();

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
    prisma.orm.public.StudyReminder.where({ userId: user.id })
      .include("pushSession", (pushSession) => pushSession.select("expiresAt"))
      .first(),
    getLearnerTimeZone({ userId: user.id }),
    findLastStudyDate(user.id),
  ]);

  const emailOn = reminder?.emailOn ?? false;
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
