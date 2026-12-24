import "server-only";
import {
  type Filter,
  type LearningEvent,
  type TransactionClient,
  asc,
  db,
  jsonAt,
  matching,
  tables,
} from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { GLASSES_TARGETS } from "../../milestones/milestone-rules";
import { toIsoDate } from "../../plans/path/plan-date";
import { loadLearnerWeek } from "../../progress/_utils/learner-week";
import { finishedActivities } from "../../progress/_utils/studied-days";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { findReminderAsk } from "../../reminders/_utils/reminder-offer";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";

export type WeekBeat = Extract<StoryBeat, { kind: "week" }>;

type ActivityDay = Pick<LearningEvent, "goalId" | "localDate"> & { madeDayStudied: boolean };

/** `activityId` is the id of the finish's row, its study block or its call. */
function finishedActivity({ activityId, userId }: { activityId: string; userId: string }) {
  return {
    ...finishedActivities({ goalId: null, userId }),
    OR: [
      { id: activityId },
      { RAW: (row) => jsonAt(row.contentIds, ["studySessionBlockId"]).eq(activityId) },
      { RAW: (row) => jsonAt(row.contentIds, ["conversationId"]).eq(activityId) },
    ],
  } satisfies Filter<"learningEvents">;
}

/**
 * The day and goal a finished activity belongs to, and whether it's the one that made that day
 * studied. Read from the ledger, where each finish commits with the day's totals, so a replay
 * answers the same.
 */
async function findActivityDay({
  activityId,
  client = db,
  userId,
}: {
  activityId: string;
  client?: TransactionClient;
  userId: string;
}): Promise<ActivityDay | null> {
  const own = await client.query.learningEvents.findFirst({
    columns: { goalId: true, id: true, localDate: true },
    orderBy: (row) => [asc(row.endedAt), asc(row.id)],
    where: finishedActivity({ activityId, userId }),
  });

  if (!own) {
    return null;
  }

  const first = await client.query.learningEvents.findFirst({
    columns: { id: true },
    orderBy: (row) => [asc(row.endedAt), asc(row.id)],
    where: { ...finishedActivities({ goalId: null, userId }), localDate: { eq: own.localDate } },
  });

  return { goalId: own.goalId, localDate: own.localDate, madeDayStudied: first?.id === own.id };
}

/** The week of the goal the activity was studied in, so it shows the rings Today does. */
export async function loadWeekBeat({
  client,
  completionId,
  goalId,
  localDate,
  userId,
}: {
  client?: TransactionClient;
  completionId: string;
  goalId: string | null;
  localDate: Date;
  userId: string;
}): Promise<WeekBeat> {
  const { days, today } = await loadLearnerWeek({ client, goalId, today: localDate, userId });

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

  return day?.madeDayStudied ? loadWeekBeat({ ...day, completionId: activityId, userId }) : null;
}

/** The glasses for days studied belong to the finish that made the last of those days studied. */
async function findStudiedDayGlasses(
  tx: TransactionClient,
  { localDate, userId }: { localDate: Date; userId: string },
): Promise<string[]> {
  const daysStudied = await tx.$count(
    tables.dailyProgress,
    matching.dailyProgress({ ...LEARNING_DAY_WHERE, date: { lte: localDate }, userId }),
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

  const { goalId, localDate } = day;

  const [glasses, week] = await readDatabaseFacts(
    tx,
    () => findStudiedDayGlasses(tx, { localDate, userId }),
    () => loadWeekBeat({ client: tx, completionId, goalId, localDate, userId }),
  );

  return { glasses, week };
}

function isLessonDone(story: CompletionStory): boolean {
  return story.beats.some((beat) => beat.kind === "done" && beat.taskKind === "learn");
}

/** A lesson played from "Try a lesson" is in no plan of the learner's, so it isn't theirs to repeat daily. */
async function isOwnPlanLesson(activity: { activityId: string; userId: string }): Promise<boolean> {
  const event = await db.query.learningEvents.findFirst({
    columns: { contentIds: true },
    orderBy: (row) => [asc(row.endedAt), asc(row.id)],
    where: finishedActivity(activity),
  });

  const lessonId = getString(event?.contentIds, "lessonId");

  if (!lessonId) {
    return false;
  }

  const goal = await db.query.goals.findFirst({
    columns: { id: true },
    where: {
      OR: [{ openingLessonId: lessonId }, { plan: { items: { lessonId } } }],
      kind: { ne: "explain" },
      userId: activity.userId,
    },
  });

  return goal !== undefined;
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
    ? { ...(await loadWeekBeat({ ...day, completionId, userId })), reminder }
    : null;
}
