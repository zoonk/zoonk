import "server-only";
import { type StudyReminder, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type PushPlatform } from "@zoonk/db/enums";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { getLearnerTimeZone } from "../learner/_utils/goal-time-zone";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { findGoalsWithNext, getStudyReminderHold } from "./_utils/reminder-goals";
import { getReminderPhone } from "./_utils/reminder-phone";
import { isReminderQuiet } from "./_utils/reminder-quiet";
import { getReminderWindow } from "./_utils/reminder-window";
import { findLastStudyDate } from "./_utils/study-reminder-view";
import { signStudyReminderUnsubscribeToken } from "./email-unsubscribe";
import { type ReminderMessage, pickReminderMessage } from "./reminder-message";

type ReminderChannel = "email" | "push";

type Destination =
  | { address: string; channel: "email"; unsubscribeToken: string }
  | { channel: "push"; platform: PushPlatform; token: string };

/** What the claim decided, carried by each delivery so a late retry can't send on another day. */
export type ReminderClaim = { endsAt: Date; localDate: Date };

/** What the claim decided from: a change to any of them while it decided leaves the day for the next sweep. */
const DECIDED_FROM = {
  columns: {
    emailOn: true,
    enabledAt: true,
    processedOn: true,
    pushOn: true,
    pushSessionId: true,
    pushToken: true,
    time: true,
  },
} as const;

type DecidedFrom = Pick<StudyReminder, keyof typeof DECIDED_FROM.columns>;

function isSameDecision(read: DecidedFrom, locked: DecidedFrom | undefined): boolean {
  return (
    locked !== undefined &&
    read.emailOn === locked.emailOn &&
    read.pushOn === locked.pushOn &&
    read.pushSessionId === locked.pushSessionId &&
    read.pushToken === locked.pushToken &&
    read.time === locked.time &&
    read.enabledAt?.getTime() === locked.enabledAt?.getTime() &&
    read.processedOn?.getTime() === locked.processedOn?.getTime()
  );
}

type ClaimOutcome =
  | ({ status: "claimed" } & ReminderClaim)
  | { status: "deferred" | "notDue" | "skipped" };

export type StudyReminderDelivery = Destination & {
  expiresAt: Date;
  locale: string;
  message: ReminderMessage;
};

/** The zone's wall clock as a Postgres `timestamp` literal, read with the same rules as the claim. */
function getLocalClock({ now, zone }: { now: Date; zone: string | null }): string {
  const timeZone = getAnswerTimeZone({ goal: zone === null ? null : { timezone: zone } });
  const local = new Date(now.getTime() + getTimeZoneOffsetMs({ date: now, timeZone }));
  return local.toISOString().slice(0, "YYYY-MM-DDTHH:mm:ss".length);
}

/**
 * A prefilter: rows whose local time, in the active goal's zone, is inside today's send window and
 * that weren't considered today. Each zone's clock is read here rather than by Postgres, so the
 * scan accepts every zone the claim does; a zone that appears mid-sweep reads as UTC until the next.
 */
export async function listDueStudyReminders(now: Date): Promise<string[]> {
  const goals = await db
    .selectDistinct({ timezone: tables.goals.timezone })
    .from(tables.goals)
    .where(matching.goals({ user: { studyReminder: true } }));

  const zones = goals.map((goal) => goal.timezone);
  const clocks = zones.map((zone) => getLocalClock({ now, zone }));

  const rows = (
    await db.execute<{ userId: string }>(sql`
    SELECT reminder.user_id AS "userId"
    FROM study_reminders AS reminder
    JOIN users AS learner ON learner.id = reminder.user_id
    LEFT JOIN user_learning_profiles AS profile ON profile.user_id = reminder.user_id
    LEFT JOIN LATERAL (
      SELECT goal.timezone FROM goals AS goal
      WHERE goal.user_id = reminder.user_id
        AND (goal.id = profile.active_goal_id
          OR (profile.active_goal_id IS NULL AND goal.status = 'active'))
      ORDER BY goal.created_at
      LIMIT 1
    ) AS active_goal ON TRUE
    LEFT JOIN unnest(${sql.param(zones)}::text[], ${sql.param(clocks)}::timestamp[]) AS zone_clock (zone, local_now)
      ON zone_clock.zone = active_goal.timezone
    CROSS JOIN LATERAL (
      SELECT COALESCE(zone_clock.local_now, ${getLocalClock({ now, zone: null })}::timestamp)
        AS local_now
    ) AS clock
    WHERE ((reminder.email_on AND NOT learner.is_anonymous) OR (reminder.push_on
      AND reminder.push_token IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM sessions AS push_session
        WHERE push_session.id = reminder.push_session_id
          AND push_session.expires_at > ${now}
      )))
      AND (reminder.processed_on IS NULL OR reminder.processed_on < clock.local_now::date)
      AND clock.local_now >= clock.local_now::date + reminder.time::time
      AND clock.local_now < clock.local_now::date + reminder.time::time + interval '60 minutes'
  `)
  ).rows;

  return rows.map((row) => row.userId);
}

async function decideClaim({
  enabledAt,
  localDate,
  now,
  timeZone,
  userId,
}: {
  enabledAt: Date | null;
  localDate: Date;
  now: Date;
  timeZone: string;
  userId: string;
}): Promise<"claimed" | "deferred" | "skipped"> {
  const lastStudyDate = await findLastStudyDate(userId);

  if (isReminderQuiet({ enabledAt, lastStudyDate, now, timeZone })) {
    return "skipped";
  }

  const hold = await getStudyReminderHold({ localDate, now, userId });

  if (hold) {
    return hold;
  }

  const goals = await findGoalsWithNext({ now, userId });
  return goals.length > 0 ? "claimed" : "skipped";
}

/**
 * Considers the learner's day once: only the claim that marks today processed sends. A skip marks
 * it too; a deferral leaves the row due for the next sweep inside the window. It decides on the
 * pool and writes only if the locked row is still the one it decided from, so the learner's lock
 * never waits on a second connection.
 */
export async function claimStudyReminder({
  now,
  userId,
}: {
  now: Date;
  userId: string;
}): Promise<ClaimOutcome> {
  const reminder = await db.query.studyReminders.findFirst({
    where: { userId },
    with: {
      pushSession: { columns: { expiresAt: true } },
      user: { columns: { isAnonymous: true } },
    },
  });

  if (
    !reminder ||
    !(
      (reminder.emailOn && !reminder.user.isAnonymous) ||
      (reminder.pushOn && getReminderPhone({ now, reminder }))
    )
  ) {
    return { status: "notDue" };
  }

  const timeZone = await getLearnerTimeZone({ userId });
  const window = getReminderWindow({ now, time: reminder.time, timeZone });

  if (!window.open || (reminder.processedOn && reminder.processedOn >= window.localDate)) {
    return { status: "notDue" };
  }

  const outcome = await decideClaim({
    enabledAt: reminder.enabledAt,
    localDate: window.localDate,
    now,
    timeZone,
    userId,
  });

  if (outcome === "deferred") {
    return { status: outcome };
  }

  return writeLearnerChange<ClaimOutcome>({ userId }, async (tx) => {
    const locked = await tx.query.studyReminders.findFirst({ ...DECIDED_FROM, where: { userId } });

    if (!isSameDecision(reminder, locked)) {
      return unchanged({ status: "notDue" as const });
    }

    foundRow(
      await tx
        .update(tables.studyReminders)
        // `updatedAt` stays: it says when the learner last chose, which a guest's login compares with.
        .set({ processedOn: window.localDate, updatedAt: reminder.updatedAt })
        .where(eq(tables.studyReminders.userId, userId))
        .returning({ id: tables.studyReminders.id }),
    );

    return outcome === "claimed"
      ? { endsAt: window.endsAt, localDate: window.localDate, status: outcome }
      : { status: outcome };
  });
}

async function findDestination({
  channel,
  now,
  userId,
}: {
  channel: ReminderChannel;
  now: Date;
  userId: string;
}): Promise<{ destination: Destination; locale: string } | null> {
  const reminder = await db.query.studyReminders.findFirst({
    where: { userId },
    with: {
      pushSession: { columns: { expiresAt: true } },
      user: { columns: { email: true, isAnonymous: true } },
    },
  });

  if (!reminder) {
    return null;
  }

  const { locale } = reminder;

  if (channel === "email") {
    return reminder.emailOn && !reminder.user.isAnonymous
      ? {
          destination: {
            address: reminder.user.email,
            channel,
            unsubscribeToken: signStudyReminderUnsubscribeToken(userId),
          },
          locale,
        }
      : null;
  }

  const phone = getReminderPhone({ now, reminder });

  return reminder.pushOn && phone
    ? { destination: { channel, platform: phone.platform, token: phone.token }, locale }
    : null;
}

/**
 * Each channel checks again before sending, retries included: still on, same destination, something
 * to go on with, no study that day. Past the claimed window's end, which is never later than that
 * day's midnight, it sends nothing.
 */
export async function readStudyReminderDelivery({
  channel,
  claim,
  now,
  userId,
}: {
  channel: ReminderChannel;
  claim: ReminderClaim;
  now: Date;
  userId: string;
}): Promise<StudyReminderDelivery | null> {
  if (now >= claim.endsAt) {
    return null;
  }

  const [found, goals, hold] = await Promise.all([
    findDestination({ channel, now, userId }),
    findGoalsWithNext({ now, userId }),
    getStudyReminderHold({ localDate: claim.localDate, now, userId }),
  ]);

  const [first, ...rest] = goals;

  if (!found || !first || hold) {
    return null;
  }

  return {
    ...found.destination,
    expiresAt: claim.endsAt,
    locale: found.locale,
    message: pickReminderMessage({ goals: [first, ...rest], localDate: claim.localDate }),
  };
}
