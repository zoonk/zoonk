import { type Goal, type StudySessionBlock } from "@zoonk/db";
import "server-only";
import { type findActiveSubscription } from "../../auth/subscription";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { getWeeklyActivity } from "../../plans/_utils/selected-item-contract";
import { getItemKey } from "../../plans/planner/plan-items";
import { type SessionPlanItem } from "../../sessions/_utils/session-plan-item";
import {
  type BlockCheckpoint,
  type BlockPayload,
  isCallCheckpoint,
  readBlockPayload,
} from "../../sessions/block-payload";
import { type PlannedCheckpoint } from "../../sessions/session-builder";
import { MIN_CHECKPOINT_QUESTIONS, getPassMark, getPlannedQuestions } from "../checkpoint-rules";
import { loadMixedItems } from "./load-weekly-challenge";
import { isPhaseChallengeLocked } from "./phase-challenge-access";
import { isWeeklyCall } from "./weekly-call";

/** A weekly call not started yet as the week's questions on its planned skills; null when they hold too few to play. */
export async function loadWeeklyQuiz({
  checkpoint: { call: _call, ...checkpoint },
  examBlueprintId,
  now,
  payload,
  userId,
}: {
  checkpoint: BlockCheckpoint;
  examBlueprintId: string | null;
  now: Date;
  payload: BlockPayload;
  userId: string;
}): Promise<(Pick<StudySessionBlock, "estimatedMinutes"> & { payload: BlockPayload }) | null> {
  const { itemIds, minutes } = await loadMixedItems({
    examBlueprintId,
    now,
    skillIds: payload.skillIds,
    userId,
  });

  if (itemIds.length < MIN_CHECKPOINT_QUESTIONS) {
    return null;
  }

  return {
    estimatedMinutes: Math.max(1, Math.round(minutes)),
    payload: {
      ...payload,
      checkpoint: { ...checkpoint, passMark: getPassMark(getPlannedQuestions(itemIds.length)) },
      itemIds,
    },
  };
}

export type SavedWeeklyFormat = { call: boolean; plusRequired: boolean };

/**
 * A saved weekly challenge keeps the format its day was built with. Once Plus lapses, a call not
 * started yet becomes the week's questions when its skills hold enough, and otherwise stays a call
 * that needs Plus.
 */
export async function readSavedWeeklyFormat({
  block,
  goal,
  readSubscription,
}: {
  block: Pick<StudySessionBlock, "kind" | "payload" | "status">;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "userId">;
  readSubscription?: typeof findActiveSubscription;
}): Promise<SavedWeeklyFormat> {
  const payload = readBlockPayload(block);
  const { checkpoint } = payload;
  const { userId } = goal;

  if (!checkpoint || !isCallCheckpoint({ checkpoint, goalKind: goal.kind })) {
    return { call: false, plusRequired: false };
  }

  if (!(await isPhaseChallengeLocked({ block, goalKind: goal.kind, readSubscription, userId }))) {
    return { call: true, plusRequired: false };
  }

  if (checkpoint.weeklyActivity === "conversation" || checkpoint.unitCall) {
    return { call: true, plusRequired: true };
  }

  const quiz = await loadWeeklyQuiz({
    checkpoint,
    examBlueprintId: goal.examBlueprintId,
    now: new Date(),
    payload,
    userId,
  });

  return quiz ? { call: false, plusRequired: false } : { call: true, plusRequired: true };
}

export async function loadSessionWeeklyConversation({
  goal,
  items,
  readSubscription,
  today,
  userId,
}: {
  goal: Parameters<typeof isWeeklyCall>[0]["goal"];
  items: readonly SessionPlanItem[];
  readSubscription?: typeof findActiveSubscription;
  today: Date;
  userId: string;
}): Promise<PlannedCheckpoint | null> {
  if (goal.kind !== "language") {
    return null;
  }

  const item = items.find(
    (entry) =>
      entry.status === "todo" &&
      entry.scheduledFor?.getTime() === today.getTime() &&
      getWeeklyActivity(entry) === "conversation",
  );

  if (!item || !(await isWeeklyCall({ goal, readSubscription, userId }))) {
    return null;
  }

  return {
    call: true,
    itemIds: [],
    kind: "weekly",
    minutes: CHECKPOINT_CALL_BLOCK_MINUTES,
    mock: false,
    passMark: 0,
    phase: null,
    planItemId: item.id,
    planItemKey: item.key ?? getItemKey(item),
    rematch: false,
    skillIds: [],
    timeLimitMinutes: null,
    title: item.titleSnapshot,
    weeklyActivity: "conversation",
  };
}
