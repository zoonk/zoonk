import { type Goal, type PlanItem } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import "server-only";
import { readEntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { getExamPrepAccess as getTierExamPrep } from "../entitlements/limits";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readSavedPlan } from "../learner/facts/saved-plan";
import { readActiveSubscription } from "../learner/facts/subscription";
import { readTodayPlanSession } from "../learner/facts/today-plan-session";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { readLearnerExamBlueprint } from "../library/exams/read-exam-blueprint";
import { getWeeklyActivity } from "../plans/_utils/selected-item-contract";
import { getExamPrepAccess } from "../sessions/_utils/exam-access";
import { readBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS, type WeeklyActivity } from "../sessions/brain-power";
import { getOfferQuestions, readBossOffer } from "./_utils/challenge-offer";
import { findNextWeeklyItem } from "./_utils/load-weekly-challenge";
import { loadMockCard } from "./_utils/mock-card";
import { isWeeklyCall } from "./_utils/weekly-call";
import { type SavedWeeklyFormat, readSavedWeeklyFormat } from "./_utils/weekly-conversation";
import { getChallengeAccess } from "./challenge-contract";
import { WEEKLY_TRICKSTER_QUESTIONS } from "./checkpoint-rules";
import {
  EXAM_DAY_CHECKLIST,
  type ExamDayChecklistItem,
  type MockConditions,
} from "./weekly-challenge-rules";

type WeeklyChallenge = {
  access: "open" | "plusRequired" | "preparing";
  call: boolean;
  brainPower: number;
  checklist: ExamDayChecklistItem[];
  conditions: MockConditions | null;
  date: Date | null;
  kind: "mixed" | "mock";
  planItemId: string;
  questions: number | null;
  /** The real exam's start time for a mock when the notice gives it; otherwise the study time. */
  startTime: string | null;
  /** The zone of an exam's start time; null for the learner's own study time. */
  timeZone: string | null;
  title: string | null;
  weeklyActivity?: WeeklyActivity;
};

/** Returns null while the saved question count is unknown. */
function getWeeklyQuestions({
  conditions,
  item,
}: {
  conditions?: Pick<MockConditions, "questions"> | null;
  item: Pick<PlanItem, "facts" | "kind">;
}): number | null {
  return (
    conditions?.questions ??
    (getWeeklyActivity(item) === "trickster"
      ? WEEKLY_TRICKSTER_QUESTIONS
      : getOfferQuestions(readBossOffer({ item })))
  );
}

/** `savedCall` is the format of the item's block when today already holds one. */
export async function loadWeeklySize({
  conditions,
  goal,
  item,
  savedCall,
  userId,
}: {
  conditions: Pick<MockConditions, "questions"> | null | undefined;
  goal: Parameters<typeof isWeeklyCall>[0]["goal"];
  item: Pick<PlanItem, "facts" | "kind">;
  savedCall: boolean | undefined;
  userId: string;
}): Promise<Pick<WeeklyChallenge, "call" | "questions">> {
  const activity = getWeeklyActivity(item);

  const call =
    savedCall ??
    (activity
      ? activity === "conversation"
      : await isWeeklyCall({ goal, readSubscription: readActiveSubscription, userId }));

  return { call, questions: call ? 0 : getWeeklyQuestions({ conditions, item }) };
}

/** The format of the item's block on today's saved day, when it holds one. */
export async function readTodayWeeklyFormat({
  goal,
  planItemId,
  timeZone,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "userId">;
  planItemId: string;
  timeZone: string;
}): Promise<SavedWeeklyFormat | null> {
  const day = await readTodayPlanSession(goal.userId, goal.id, timeZone);

  const block = day?.blocks.find(
    (candidate) =>
      candidate.kind === "checkpoint" && readBlockPayload(candidate).planItemId === planItemId,
  );

  return block
    ? readSavedWeeklyFormat({ block, goal, readSubscription: readActiveSubscription })
    : null;
}

async function loadSavedWeeklySize({
  conditions,
  goal,
  item,
  timeZone,
}: {
  conditions: MockConditions | null;
  goal: Parameters<typeof readTodayWeeklyFormat>[0]["goal"] &
    Parameters<typeof isWeeklyCall>[0]["goal"];
  item: Pick<PlanItem, "facts" | "id" | "kind">;
  timeZone: string;
}) {
  const saved = await readTodayWeeklyFormat({ goal, planItemId: item.id, timeZone });

  const size = await loadWeeklySize({
    conditions,
    goal,
    item,
    savedCall: saved?.call,
    userId: goal.userId,
  });

  return { plusRequired: Boolean(saved?.plusRequired), size };
}

export type WeeklyChallengeResult =
  | { challenge: WeeklyChallenge | null; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

export async function getWeeklyChallenge({
  goalId,
  timeZone: requestTimeZone,
}: {
  goalId: string;
  timeZone?: string;
}): Promise<WeeklyChallengeResult> {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned;

  const [items, blueprint] = await Promise.all([
    readSavedPlan(owned.userId, goalId).then((plan) => plan?.items ?? []),
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: new Date(), timeZone });
  const hasMock = items.some((item) => item.kind === "mock" && item.status === "todo");

  const viewer = hasMock ? await readEntitlementViewer() : null;

  const access = getExamPrepAccess({
    examPrep: viewer ? getTierExamPrep(viewer.tier) : null,
    goal,
  });

  const item = findNextWeeklyItem({ includesMockExams: access.includesMockExams, items, today });

  if (!item) {
    return { challenge: null, status: "ready" };
  }

  const isMock = item.kind === "mock";

  const card = isMock
    ? await loadMockCard({ blueprint, date: item.scheduledFor ?? today, goal, today })
    : null;

  const conditions = card?.conditions ?? null;
  const weeklyActivity = getWeeklyActivity(item);
  const { plusRequired, size } = await loadSavedWeeklySize({ conditions, goal, item, timeZone });

  return {
    challenge: {
      access: getChallengeAccess({
        plusRequired: isMock ? !access.includesMockExams : plusRequired,
        preparing: card?.preparing,
      }),
      brainPower: BRAIN_POWER_BONUS.weeklyChallenge,
      checklist: isMock ? [...EXAM_DAY_CHECKLIST] : [],
      conditions,
      date: item.scheduledFor,
      kind: isMock ? "mock" : "mixed",
      planItemId: item.id,
      ...size,
      startTime: card?.startTime ?? goal.studyTime,
      timeZone: card?.startTime ? card.timeZone : null,
      title: item.titleSnapshot.trim() || null,
      ...(weeklyActivity && { weeklyActivity }),
    },
    status: "ready",
  };
}
