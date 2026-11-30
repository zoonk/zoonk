import { type Goal, type PlanItem, type StudySessionBlock, prisma } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type findActiveSubscription } from "../../auth/subscription";
import { loadWeeklyOutline } from "../../exams/mocks/_utils/plan-weekly-mock";
import { loadScheduledMock } from "../../exams/mocks/_utils/scheduled-mock";
import { countPlannedQuestions } from "../../exams/mocks/mock-plan";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type MockIdentity, findScheduledMock } from "../../plans/planner/mock-identity";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { getItemKey } from "../../plans/planner/plan-items";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { type SessionPlanItem } from "../../sessions/_utils/session-plan-item";
import {
  type BlockCheckpoint,
  type BlockPayload,
  isCallCheckpoint,
  readBlockPayload,
} from "../../sessions/block-payload";
import { type PlannedCheckpoint } from "../../sessions/session-builder";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import {
  MIN_CHECKPOINT_QUESTIONS,
  getPassMark,
  getPlannedQuestions,
  selectCheckpointItems,
} from "../checkpoint-rules";
import { isPastPlusOnlyMock } from "../plus-only-mock";
import { loadCheckpointCandidates } from "./checkpoint-candidates";
import { isPhaseChallengeLocked } from "./phase-challenge-access";
import { isWeeklyCall } from "./weekly-call";

const WEEK_DAYS = 7;

export const WEEKLY_CHALLENGE_KINDS = ["checkpoint", "mock"] as const satisfies PlanItem["kind"][];

const WEEKLY_KINDS = new Set<PlanItem["kind"]>(WEEKLY_CHALLENGE_KINDS);

export function isWeeklyChallengeItem(item: Pick<PlanItem, "kind">): boolean {
  return WEEKLY_KINDS.has(item.kind);
}

type WeeklyItem = Pick<PlanItem, "kind" | "scheduledFor" | "status">;

export function findNextWeeklyItem<Item extends WeeklyItem>({
  includesMockExams,
  items,
  today,
}: {
  includesMockExams: boolean;
  items: readonly Item[];
  today: Date;
}): Item | undefined {
  return items.find(
    (item) =>
      isWeeklyChallengeItem(item) &&
      item.status === "todo" &&
      !isPastPlusOnlyMock({ includesMockExams, item, today }),
  );
}

export function isPlusOnlyMockDay({
  includesMockExams,
  items,
  today,
}: {
  includesMockExams: boolean;
  items: readonly WeeklyItem[];
  today: Date;
}): boolean {
  const item = findNextWeeklyItem({ includesMockExams, items, today });

  return (
    !includesMockExams &&
    item?.kind === "mock" &&
    item.scheduledFor !== null &&
    item.scheduledFor <= today
  );
}

async function loadMockItems({
  goal,
  identity: selectedIdentity,
  planItemId,
  structure,
  today,
  userId,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "targetDate">;
  identity?: MockIdentity | null;
  planItemId: string | null;
  structure: ExamStructure | null;
  today: Date;
  userId: string;
}) {
  const identity =
    selectedIdentity === undefined
      ? await loadScheduledMock({ date: today, goalId: goal.id, planItemId })
      : selectedIdentity;

  const { outline } = await loadWeeklyOutline({ goal, identity, structure, today, userId });

  return {
    itemIds: [],
    minutes: outline.minutes,
    mockIdentity: { day: outline.day, fullLength: outline.fullLength },
    mockQuestions: countPlannedQuestions(outline),
    timeLimitMinutes: outline.minutes,
  };
}

/** Returns skills in plan order so rebuilding keeps the same questions. */
export async function loadWeekSkillIds({
  now,
  skillIds,
  userId,
}: {
  now: Date;
  skillIds: readonly string[];
  userId: string;
}): Promise<string[]> {
  const rows = await prisma.attempt.groupBy({
    by: ["skillId"],
    where: {
      answeredAt: { gte: new Date(now.getTime() - WEEK_DAYS * MS_PER_DAY) },
      skillId: { in: [...skillIds] },
      userId,
    },
  });

  const answered = new Set(rows.map((row) => row.skillId));
  return skillIds.filter((skillId) => answered.has(skillId));
}

/** Asks the skills answered this week; a week with none asks every skill the challenge was planned on. */
export async function loadMixedItems({
  examBlueprintId,
  now,
  skillIds,
  userId,
}: {
  examBlueprintId: string | null;
  now: Date;
  skillIds: readonly string[];
  userId: string;
}) {
  const weekSkills = await loadWeekSkillIds({ now, skillIds, userId });
  const asked = weekSkills.length > 0 ? weekSkills : skillIds;
  const candidates = await loadCheckpointCandidates({ examBlueprintId, skillIds: asked, userId });
  const itemIds = selectCheckpointItems({ candidates, skillIds: asked });

  return {
    itemIds,
    minutes: getCheckpointMinutes(getPlannedQuestions(itemIds.length)),
    studied: weekSkills.length > 0,
    timeLimitMinutes: null,
  };
}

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

  const quiz = await loadWeeklyQuiz({
    checkpoint,
    examBlueprintId: goal.examBlueprintId,
    now: new Date(),
    payload,
    userId,
  });

  return quiz ? { call: false, plusRequired: false } : { call: true, plusRequired: true };
}

export type SessionWeeklyChallenge = {
  checkpoint: PlannedCheckpoint | null;
  plusRequired: boolean;
};

export async function loadSessionWeeklyChallenge({
  goal,
  includesMockExams,
  items,
  mockFunding,
  mockSkillIds,
  now,
  readSubscription,
  skillIds,
  structure,
  today,
  userId,
}: {
  goal: Pick<Goal, "details" | "examBlueprintId" | "id" | "kind" | "targetDate" | "targetLanguage">;
  includesMockExams: boolean;
  items: readonly SessionPlanItem[];
  mockFunding?: PlanSettings["mockFunding"];
  /** Include every exam topic, even those omitted from the plan's teaching days. */
  mockSkillIds: readonly string[];
  now: Date;
  readSubscription?: typeof findActiveSubscription;
  skillIds: readonly string[];
  structure: ExamStructure | null;
  today: Date;
  userId: string;
}): Promise<SessionWeeklyChallenge> {
  const item = findNextWeeklyItem({ includesMockExams, items, today });

  if (!item || !item.scheduledFor || item.scheduledFor > today) {
    return { checkpoint: null, plusRequired: false };
  }

  const isMock = item.kind === "mock";

  if (isPlusOnlyMockDay({ includesMockExams, items, today })) {
    return { checkpoint: null, plusRequired: true };
  }

  const asked = isMock ? mockSkillIds : skillIds;

  const identity = {
    kind: "weekly" as const,
    phase: item.phase,
    planItemId: item.id,
    planItemKey: getItemKey(item),
    rematch: false,
    skillIds: [...asked],
    title: item.titleSnapshot,
  };

  if (!isMock && (await isWeeklyCall({ goal, readSubscription, userId }))) {
    return {
      checkpoint: {
        ...identity,
        call: true,
        itemIds: [],
        minutes: CHECKPOINT_CALL_BLOCK_MINUTES,
        mock: false,
        passMark: 0,
        timeLimitMinutes: null,
      },
      plusRequired: false,
    };
  }

  const { studied, ...picked } = isMock
    ? {
        ...(await loadMockItems({
          goal,
          identity: mockFunding
            ? findScheduledMock({ date: toIsoDate(item.scheduledFor), funding: mockFunding })
            : undefined,
          planItemId: item.id,
          structure,
          today,
          userId,
        })),
        studied: true,
      }
    : await loadMixedItems({ examBlueprintId: goal.examBlueprintId, now, skillIds, userId });

  if (!studied) {
    return { checkpoint: null, plusRequired: false };
  }

  const questions =
    "mockQuestions" in picked ? picked.mockQuestions : getPlannedQuestions(picked.itemIds.length);

  return {
    checkpoint: { ...picked, ...identity, mock: isMock, passMark: getPassMark(questions) },
    plusRequired: false,
  };
}
