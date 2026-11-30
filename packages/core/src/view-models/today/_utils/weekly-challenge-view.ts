import "server-only";
import { prisma } from "@zoonk/db";
import { findNextWeeklyItem } from "../../../checkpoints/_utils/load-weekly-challenge";
import { loadMockCard } from "../../../checkpoints/_utils/mock-card";
import { getChallengeAccess } from "../../../checkpoints/challenge-contract";
import { MIN_CHECKPOINT_QUESTIONS } from "../../../checkpoints/checkpoint-rules";
import {
  type WeeklyChallengeResult,
  getWeeklyChallenge,
  loadWeeklySize,
} from "../../../checkpoints/get-weekly-challenge";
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
  savedCall,
  selection,
  session,
}: {
  item: SessionPlanItem;
  savedCall: boolean | undefined;
  selection: SelectedDayPlan;
  session: DayView;
}): Promise<TodayView["weeklyChallenge"]> {
  const { goal } = selection.context;
  const isMock = item.kind === "mock";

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

  const size = await loadWeeklySize({
    conditions: card?.conditions,
    goal,
    item,
    savedCall,
    userId: goal.userId,
  });

  return {
    access: getChallengeAccess({
      plusRequired: isMock && !session.examAccess.includesMockExams,
      preparing: card?.preparing,
    }),
    ...size,
    date: item.scheduledFor,
    kind: isMock ? "mock" : "mixed",
    planItemId: item.id,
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
    };
  }

  return selection
    ? readSelectedCard({ item, savedCall: block?.checkpoint?.call, selection, session })
    : toWeeklyChallenge(await getWeeklyChallenge({ goalId, timeZone }));
}
