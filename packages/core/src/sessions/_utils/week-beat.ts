import "server-only";
import { type LearningEvent, type TransactionClient, prisma } from "@zoonk/db";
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

type ActivityReader = Pick<TransactionClient, "dailyProgress" | "learningEvent">;

const FINISH_ORDER = [{ endedAt: "asc" }, { id: "asc" }] as const;

function finishedActivities(userId: string) {
  return { endedAt: { not: null }, kind: { not: "session" as const }, userId };
}

/** `activityId` is the id of the finish's row, its study block or its call. */
function finishedActivity({ activityId, userId }: { activityId: string; userId: string }) {
  return {
    ...finishedActivities(userId),
    OR: [
      { id: activityId },
      { contentIds: { equals: activityId, path: ["studySessionBlockId"] } },
      { contentIds: { equals: activityId, path: ["conversationId"] } },
    ],
  };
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
  client?: ActivityReader;
  userId: string;
}): Promise<ActivityDay | null> {
  const own: Pick<LearningEvent, "id" | "localDate"> | null = await client.learningEvent.findFirst({
    orderBy: [...FINISH_ORDER],
    select: { id: true, localDate: true },
    where: finishedActivity({ activityId, userId }),
  });

  if (!own) {
    return null;
  }

  const first = await client.learningEvent.findFirst({
    orderBy: [...FINISH_ORDER],
    select: { id: true },
    where: { ...finishedActivities(userId), localDate: own.localDate },
  });

  return { localDate: own.localDate, madeDayStudied: first?.id === own.id };
}

export async function loadWeekBeat({
  client = prisma,
  completionId,
  localDate,
  userId,
}: {
  client?: ActivityReader;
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
  const daysStudied = await tx.dailyProgress.count({
    where: { ...LEARNING_DAY_WHERE, date: { lte: localDate }, userId },
  });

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
  const event = await prisma.learningEvent.findFirst({
    orderBy: [...FINISH_ORDER],
    select: { contentIds: true },
    where: finishedActivity(activity),
  });

  const lessonId = getString(event?.contentIds, "lessonId");

  if (!lessonId) {
    return false;
  }

  const goal = await prisma.goal.findFirst({
    select: { id: true },
    where: {
      OR: [{ openingLessonId: lessonId }, { plan: { items: { some: { lessonId } } } }],
      kind: { not: "explain" },
      userId: activity.userId,
    },
  });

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
