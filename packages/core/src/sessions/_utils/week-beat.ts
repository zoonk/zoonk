import "server-only";
import { type TransactionClient, and, countRows, jsonAt, or, prisma } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { GLASSES_TARGETS } from "../../milestones/milestone-rules";
import { toIsoDate } from "../../plans/path/plan-date";
import { loadLearnerWeek } from "../../progress/_utils/learner-week";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { findReminderAsk } from "../../reminders/_utils/reminder-offer";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";

export type WeekBeat = Extract<StoryBeat, { kind: "week" }>;

type ActivityDay = { localDate: Date; madeDayStudied: boolean };

/** Oldest finish first. */
function finishedActivities(client: TransactionClient, userId: string) {
  return client.orm.public.LearningEvent.where({ userId })
    .where((event) => and(event.endedAt.isNotNull(), event.kind.neq("session")))
    .orderBy([(event) => event.endedAt.asc(), (event) => event.id.asc()]);
}

/** `activityId` is the id of the finish's row, its study block or its call. */
function finishedActivity(
  client: TransactionClient,
  { activityId, userId }: { activityId: string; userId: string },
) {
  return finishedActivities(client, userId).where((event, tools) =>
    or(
      event.id.eq(activityId),
      jsonAt(tools, event.contentIds, ["studySessionBlockId"]).eq(activityId),
      jsonAt(tools, event.contentIds, ["conversationId"]).eq(activityId),
    ),
  );
}

/**
 * The day a finished activity belongs to, and whether it's the one that made that day studied. Read
 * from the ledger, where each finish commits with the day's totals, so a replay answers the same.
 */
async function findActivityDay({
  activityId,
  client = prisma,
  userId,
}: {
  activityId: string;
  client?: TransactionClient;
  userId: string;
}): Promise<ActivityDay | null> {
  const own = await finishedActivity(client, { activityId, userId })
    .select("id", "localDate")
    .first();

  if (!own) {
    return null;
  }

  const first = await finishedActivities(client, userId)
    .where({ localDate: own.localDate })
    .select("id")
    .first();

  return { localDate: own.localDate, madeDayStudied: first?.id === own.id };
}

export async function loadWeekBeat({
  client = prisma,
  completionId,
  localDate,
  userId,
}: {
  client?: TransactionClient;
  completionId: string;
  localDate: Date;
  userId: string;
}): Promise<WeekBeat> {
  const { days, today } = await loadLearnerWeek({ client, today: localDate, userId });

  return {
    days: days.map(({ date, studied }) => ({ date, studied })),
    id: `week:${completionId}`,
    kind: "week",
    reminder: null,
    today,
  };
}

/** For a result with a page of its own instead of a story; null unless it made its day studied. */
export async function findWeekBeat({
  activityId,
  userId,
}: {
  activityId: string;
  userId: string;
}): Promise<WeekBeat | null> {
  const day = await findActivityDay({ activityId, userId });

  return day?.madeDayStudied
    ? loadWeekBeat({ completionId: activityId, localDate: day.localDate, userId })
    : null;
}

/** The glasses for days studied belong to the finish that made the last of those days studied. */
async function findStudiedDayGlasses(
  tx: TransactionClient,
  { localDate, userId }: { localDate: Date; userId: string },
): Promise<string[]> {
  const daysStudied = await countRows(
    tx.orm.public.DailyProgress.where(LEARNING_DAY_WHERE).where((row) =>
      and(row.date.lte(localDate), row.userId.eq(userId)),
    ),
  );

  return daysStudied === GLASSES_TARGETS.daysStudied ? ["catEye"] : [];
}

export async function loadStudiedDay(
  tx: TransactionClient,
  {
    activityId,
    completionId,
    userId,
  }: { activityId: string; completionId: string; userId: string },
): Promise<{ glasses: string[]; week: StoryBeat | null }> {
  const day = await findActivityDay({ activityId, client: tx, userId });

  if (!day?.madeDayStudied) {
    return { glasses: [], week: null };
  }

  const { localDate } = day;

  const [glasses, week] = await readDatabaseFacts(
    tx,
    () => findStudiedDayGlasses(tx, { localDate, userId }),
    () => loadWeekBeat({ client: tx, completionId, localDate, userId }),
  );

  return { glasses, week };
}

function isLessonDone(story: CompletionStory): boolean {
  return story.beats.some((beat) => beat.kind === "done" && beat.taskKind === "learn");
}

/** A lesson played from "Try a lesson" is in no plan of the learner's, so it isn't theirs to repeat daily. */
async function isOwnPlanLesson(activity: { activityId: string; userId: string }): Promise<boolean> {
  const event = await finishedActivity(prisma, activity).select("contentIds").first();

  const lessonId = getString(event?.contentIds, "lessonId");

  if (!lessonId) {
    return false;
  }

  const goal = await prisma.orm.public.Goal.where((row) =>
    and(
      or(
        row.openingLessonId.eq(lessonId),
        row.plan.some((plan) => plan.items.some((item) => item.lessonId.eq(lessonId))),
      ),
      row.kind.neq("explain"),
      row.userId.eq(activity.userId),
    ),
  )
    .select("id")
    .first();

  return goal !== null;
}

/** A day already studied has no rings of its own in a lesson's story, so the ask brings them. */
export async function findLiveWeek({
  completedAt,
  story,
  timeZone,
  userId,
}: {
  completedAt: Date | null;
  story: CompletionStory;
  timeZone: string;
  userId: string;
}): Promise<StoryBeat | null> {
  const week = story.beats.find((beat) => beat.kind === "week") ?? null;

  const lesson = isLessonDone(story);

  if (!week && !lesson) {
    return null;
  }

  const now = await getRequestInstant();
  const today = getActivityDay({ finishedAt: now, goal: null, timeZone });

  if (week && week.today !== toIsoDate(today)) {
    return null;
  }

  const reminder =
    completedAt && lesson
      ? await findReminderAsk({ finishedAt: completedAt, now, timeZone, userId })
      : null;

  const { completionId } = story;

  if (!reminder || !(await isOwnPlanLesson({ activityId: completionId, userId }))) {
    return week;
  }

  if (week) {
    return { ...week, reminder };
  }

  const day = await findActivityDay({ activityId: completionId, userId });

  return day?.localDate.getTime() === today.getTime()
    ? { ...(await loadWeekBeat({ completionId, localDate: day.localDate, userId })), reminder }
    : null;
}
