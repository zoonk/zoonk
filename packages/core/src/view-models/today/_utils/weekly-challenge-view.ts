import { type Goal, prisma } from "@zoonk/db";
import { findNextWeeklyItem } from "../../../checkpoints/_utils/load-weekly-challenge";
import { loadMockCard } from "../../../checkpoints/_utils/mock-card";
import "server-only";
import { isWeeklyCall } from "../../../checkpoints/_utils/weekly-call";
import { type SavedWeeklyFormat } from "../../../checkpoints/_utils/weekly-conversation";
import { getChallengeAccess } from "../../../checkpoints/challenge-contract";
import { MIN_CHECKPOINT_QUESTIONS } from "../../../checkpoints/checkpoint-rules";
import {
  type WeeklyChallengeResult,
  getWeeklyChallenge,
  loadWeeklySize,
  readTodayWeeklyFormat,
} from "../../../checkpoints/get-weekly-challenge";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { readActiveSubscription } from "../../../learner/facts/subscription";
import { readLearnerExamBlueprint } from "../../../library/exams/read-exam-blueprint";
import { getWeeklyActivity } from "../../../plans/_utils/selected-item-contract";
import { getStartOfWeek } from "../../../plans/planner/plan-calendar";
import { type SelectedDayPlan } from "../../../sessions/_utils/selected-day-plan";
import { type SessionPlanItem } from "../../../sessions/_utils/session-plan-item";
import { type DayView } from "../../../sessions/day-view";
import { type TodayView } from "../get-today-view";
import { type TodayWeeklyChallenge } from "../weekly-activity-card";

function toWeeklyChallenge(result: WeeklyChallengeResult): TodayView["weeklyChallenge"] {
  if (result.status !== "ready" || !result.challenge) {
    return null;
  }

  const { challenge } = result;

  return {
    access: challenge.access,
    call: challenge.call,
    date: challenge.date,
    kind: challenge.kind,
    planItemId: challenge.planItemId,
    questions: challenge.questions,
    timeLimitMinutes: challenge.conditions?.timeLimitMinutes ?? null,
    title: challenge.title,
    ...(challenge.weeklyActivity && { weeklyActivity: challenge.weeklyActivity }),
  };
}

/** Use the same authorized selection for the card's date, identity, and funding. */
async function readSelectedCard({
  item,
  saved,
  selection,
  session,
}: {
  item: SessionPlanItem;
  saved: SavedWeeklyFormat | null;
  selection: SelectedDayPlan;
  session: DayView;
}): Promise<TodayView["weeklyChallenge"]> {
  const { goal } = selection.context;
  const isMock = item.kind === "mock";
  const weeklyActivity = getWeeklyActivity(item);

  const blueprint =
    isMock && goal.examBlueprintId
      ? await readLearnerExamBlueprint({
          blueprintId: goal.examBlueprintId,
          language: goal.language,
        })
      : null;

  const card = isMock
    ? await loadMockCard({
        blueprint,
        date: item.scheduledFor ?? session.localDate,
        goal,
        source: selection.source,
        today: session.localDate,
      })
    : null;

  const size = await loadWeeklySize({
    conditions: card?.conditions,
    goal,
    item,
    savedCall: saved?.call,
    userId: goal.userId,
  });

  return {
    access: getChallengeAccess({
      plusRequired: isMock ? !session.examAccess.includesMockExams : Boolean(saved?.plusRequired),
      preparing: card?.preparing,
    }),
    ...size,
    date: item.scheduledFor,
    kind: isMock ? "mock" : "mixed",
    planItemId: item.id,
    timeLimitMinutes: card?.conditions.timeLimitMinutes ?? null,
    title: item.titleSnapshot.trim() || null,
    ...(weeklyActivity && { weeklyActivity }),
  };
}

/** A language day hides a weekly call its learner can't start, so its format comes from the saved day. */
function readHiddenWeeklyFormat({
  item,
  selection,
  timeZone,
}: {
  item: SessionPlanItem;
  selection: SelectedDayPlan;
  timeZone: string | undefined;
}): Promise<SavedWeeklyFormat | null> {
  const { goal } = selection.context;

  if (goal.kind !== "language" || !item.id) {
    return Promise.resolve(null);
  }

  return readTodayWeeklyFormat({
    goal,
    planItemId: item.id,
    timeZone: getAnswerTimeZone({ goal, timeZone }),
  });
}

async function readTodayWeeklyChallenge({
  goalId,
  item,
  selection,
  timeZone,
  session,
}: {
  goalId: string;
  item: SessionPlanItem;
  selection?: SelectedDayPlan | null;
  timeZone?: string;
  session: DayView;
}): Promise<TodayView["weeklyChallenge"]> {
  const block = session.blocks.findLast(
    (candidate) => candidate.planItemId === item.id && candidate.checkpoint?.kind === "weekly",
  );

  if (block?.checkpoint && (block.checkpoint.call || block.questions >= MIN_CHECKPOINT_QUESTIONS)) {
    return {
      access: getChallengeAccess({
        plusRequired: block.checkpoint.mock && !session.examAccess.includesMockExams,
        preparing: block.preparing,
      }),
      call: block.checkpoint.call,
      date: item.scheduledFor,
      kind: block.checkpoint.mock ? "mock" : "mixed",
      planItemId: item.id,
      questions: block.questions,
      timeLimitMinutes: block.checkpoint.timeLimitMinutes,
      title: item.titleSnapshot.trim() || null,
      ...(block.checkpoint.weeklyActivity && { weeklyActivity: block.checkpoint.weeklyActivity }),
    };
  }

  if (!selection) {
    return toWeeklyChallenge(await getWeeklyChallenge({ goalId, timeZone }));
  }

  const saved = block?.checkpoint
    ? { call: block.checkpoint.call, plusRequired: false }
    : await readHiddenWeeklyFormat({ item, selection, timeZone });

  return readSelectedCard({ item, saved, selection, session });
}

function toActivityCard({ call, kind, weeklyActivity, ...card }: TodayWeeklyChallenge) {
  if (weeklyActivity) {
    return { ...card, activity: weeklyActivity };
  }

  const activity = call ? ("conversation" as const) : ("trickster" as const);
  return { ...card, activity: kind === "mock" ? ("mockExam" as const) : activity };
}

export async function readTodayWeeklyActivities({
  goal,
  selection,
  timeZone,
  session,
}: Omit<Parameters<typeof readTodayWeeklyChallenge>[0], "goalId" | "item"> & { goal: Goal }) {
  const { id: goalId, userId } = goal;

  const items: readonly SessionPlanItem[] = selection
    ? selection.items
    : await prisma.planItem.findMany({
        orderBy: { position: "asc" },
        where: {
          OR: [
            { status: "todo" },
            {
              kind: "boss",
              scheduledFor: { gte: getStartOfWeek(session.localDate) },
              status: "done",
            },
          ],
          kind: { in: ["boss", "checkpoint", "mock"] },
          plan: { goalId },
        },
      });

  const item = findNextWeeklyItem({
    includesMockExams: session.examAccess.includesMockExams,
    items,
    today: session.localDate,
  });

  const legacy = item
    ? await readTodayWeeklyChallenge({ goalId, item, selection, session, timeZone })
    : null;

  const conversation = items.find(
    (entry) =>
      entry.status === "todo" &&
      entry.scheduledFor &&
      entry.scheduledFor >= session.localDate &&
      getWeeklyActivity(entry) === "conversation",
  );

  const activities: NonNullable<TodayView["weeklyActivities"]> = legacy
    ? [toActivityCard(legacy)]
    : [];

  if (conversation && !legacy?.call) {
    const started = session.blocks.some(
      (block) =>
        block.planItemId === conversation.id &&
        block.checkpoint?.call &&
        (block.status === "active" || block.status === "completed"),
    );

    const open =
      started || (await isWeeklyCall({ goal, readSubscription: readActiveSubscription, userId }));

    activities.push({
      access: open ? "open" : "plusRequired",
      activity: "conversation",
      date: conversation.scheduledFor,
      planItemId: conversation.id,
      questions: 0,
      timeLimitMinutes: null,
      title: conversation.titleSnapshot.trim() || null,
    });
  }

  return { activities, legacy };
}
