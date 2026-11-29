import "server-only";
import { prisma } from "@zoonk/db";
import { findNextWeeklyItem } from "../../../checkpoints/_utils/load-weekly-challenge";
import { loadMockCard } from "../../../checkpoints/_utils/mock-card";
import { isWeeklyCall } from "../../../checkpoints/_utils/weekly-call";
import { getChallengeAccess } from "../../../checkpoints/challenge-contract";
import { MIN_CHECKPOINT_QUESTIONS } from "../../../checkpoints/checkpoint-rules";
import {
  type WeeklyChallengeResult,
  getWeeklyChallenge,
  getWeeklyQuestions,
} from "../../../checkpoints/get-weekly-challenge";
import { readActiveSubscription } from "../../../learner/facts/subscription";
import { readExamBlueprint } from "../../../library/exams/read-exam-blueprint";
import { type SelectedDayPlan } from "../../../sessions/_utils/selected-day-plan";
import { type SessionPlanItem } from "../../../sessions/_utils/session-plan-item";
import { type DayView } from "../../../sessions/day-view";
import { type TodayView } from "../get-today-view";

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
  };
}

/** Use the same authorized selection for the card's date, identity, and funding. */
async function readSelectedCard({
  item,
  selection,
  session,
}: {
  item: SessionPlanItem;
  selection: SelectedDayPlan;
  session: DayView;
}): Promise<TodayView["weeklyChallenge"]> {
  const { goal } = selection.context;
  const isMock = item.kind === "mock";

  const call =
    !isMock &&
    (await isWeeklyCall({ goal, readSubscription: readActiveSubscription, userId: goal.userId }));

  const blueprint =
    isMock && goal.examBlueprintId ? await readExamBlueprint(goal.examBlueprintId) : null;

  const card = isMock
    ? await loadMockCard({
        blueprint,
        date: item.scheduledFor ?? session.localDate,
        goal,
        source: selection.source,
        today: session.localDate,
      })
    : null;

  return {
    access: getChallengeAccess({
      plusRequired: isMock && !session.examAccess.includesMockExams,
      preparing: card?.preparing,
    }),
    call,
    date: item.scheduledFor,
    kind: isMock ? "mock" : "mixed",
    planItemId: item.id,
    questions: call ? 0 : getWeeklyQuestions({ conditions: card?.conditions, item }),
    timeLimitMinutes: card?.conditions.timeLimitMinutes ?? null,
    title: item.titleSnapshot.trim() || null,
  };
}

/** Internal: Today already resolved the owned goal and its authoritative day. */
export async function readTodayWeeklyChallenge({
  goalId,
  selection,
  timeZone,
  session,
}: {
  goalId: string;
  selection?: SelectedDayPlan | null;
  timeZone?: string;
  session: DayView;
}): Promise<TodayView["weeklyChallenge"]> {
  const items: readonly SessionPlanItem[] = selection
    ? selection.items
    : await prisma.planItem.findMany({
        orderBy: { position: "asc" },
        where: { kind: { in: ["checkpoint", "mock"] }, plan: { goalId }, status: "todo" },
      });

  const item = findNextWeeklyItem({
    includesMockExams: session.examAccess.includesMockExams,
    items,
    today: session.localDate,
  });

  if (!item) {
    return null;
  }

  const block = session.blocks.find(
    (candidate) =>
      candidate.planItemId === item.id &&
      candidate.checkpoint?.kind === "weekly" &&
      (candidate.checkpoint.call || candidate.questions >= MIN_CHECKPOINT_QUESTIONS),
  );

  if (block?.checkpoint) {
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
    };
  }

  return selection
    ? readSelectedCard({ item, selection, session })
    : toWeeklyChallenge(await getWeeklyChallenge({ goalId, timeZone }));
}
