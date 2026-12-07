import { type Goal, type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type findActiveSubscription } from "../../auth/subscription";
import { loadWeeklyOutline } from "../../exams/mocks/_utils/plan-weekly-mock";
import { loadScheduledMock } from "../../exams/mocks/_utils/scheduled-mock";
import { countPlannedQuestions } from "../../exams/mocks/mock-plan";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getWeeklyActivity } from "../../plans/_utils/selected-item-contract";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { type MockIdentity, findScheduledMock } from "../../plans/planner/mock-identity";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { getItemKey } from "../../plans/planner/plan-items";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { getFightWeek, listPhaseFightWeeks } from "../../plans/planner/weekly-trickster-plan";
import { type SessionPlanItem } from "../../sessions/_utils/session-plan-item";
import { type PlannedCheckpoint } from "../../sessions/session-builder";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import {
  WEEKLY_TRICKSTER_QUESTIONS,
  getPassMark,
  getPlannedQuestions,
  selectCheckpointItems,
} from "../checkpoint-rules";
import { isPastPlusOnlyMock } from "../plus-only-mock";
import { loadCheckpointCandidates } from "./checkpoint-candidates";
import { findLastCheckpointResult } from "./checkpoint-results";
import { isWeeklyCall } from "./weekly-call";

const WEEK_DAYS = 7;

export const WEEKLY_CHALLENGE_KINDS = ["checkpoint", "mock"] as const satisfies PlanItem["kind"][];

const WEEKLY_KINDS = new Set<PlanItem["kind"]>(WEEKLY_CHALLENGE_KINDS);

export function isWeeklyChallengeItem(item: Pick<PlanItem, "kind">): boolean {
  return WEEKLY_KINDS.has(item.kind);
}

type WeeklyItem = Pick<PlanItem, "kind" | "scheduledFor" | "status"> & {
  facts?: PlanItem["facts"];
};

export function findNextWeeklyItem<Item extends WeeklyItem>({
  includesMockExams,
  items,
  today,
}: {
  includesMockExams: boolean;
  items: readonly Item[];
  today: Date;
}): Item | undefined {
  const week = getFightWeek({ scheduledFor: today });
  const phaseWeeks = listPhaseFightWeeks(items);

  return items.find((item) => {
    if (!isWeeklyChallengeItem(item) || item.status !== "todo" || readUnitCallFact(item.facts)) {
      return false;
    }

    const activity = getWeeklyActivity(item);

    if (activity === "conversation") {
      return false;
    }

    if (activity === "trickster") {
      const dueWeek = getFightWeek(item);
      return dueWeek !== null && week !== null && dueWeek >= week && !phaseWeeks.has(dueWeek);
    }

    return !isPastPlusOnlyMock({ includesMockExams, item, today });
  });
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
  tx = prisma,
  userId,
}: {
  now: Date;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<string[]> {
  const rows = await tx.attempt.groupBy({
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
  target,
  tx,
  userId,
}: {
  examBlueprintId: string | null;
  now: Date;
  skillIds: readonly string[];
  target?: number;
  tx?: TransactionClient;
  userId: string;
}) {
  const weekSkills = await loadWeekSkillIds({ now, skillIds, tx, userId });
  const asked = weekSkills.length > 0 ? weekSkills : skillIds;

  const candidates = await loadCheckpointCandidates({
    examBlueprintId,
    skillIds: asked,
    tx,
    userId,
  });

  const itemIds = selectCheckpointItems({ candidates, skillIds: asked, target });

  return {
    itemIds,
    minutes: getCheckpointMinutes(getPlannedQuestions(itemIds.length, target)),
    studied: weekSkills.length > 0,
    timeLimitMinutes: null,
  };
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
  const weeklyActivity = getWeeklyActivity(item);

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
    ...(weeklyActivity && { weeklyActivity }),
    title: item.titleSnapshot,
  };

  if (!weeklyActivity && !isMock && (await isWeeklyCall({ goal, readSubscription, userId }))) {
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
    : await loadMixedItems({
        examBlueprintId: goal.examBlueprintId,
        now,
        skillIds,
        target: weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
        userId,
      });

  if (!studied) {
    return { checkpoint: null, plusRequired: false };
  }

  const questions =
    "mockQuestions" in picked
      ? picked.mockQuestions
      : getPlannedQuestions(
          picked.itemIds.length,
          weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
        );

  const last =
    weeklyActivity === "trickster" && item.id
      ? await findLastCheckpointResult({ planItemId: item.id, userId })
      : null;

  return {
    checkpoint: {
      ...picked,
      ...identity,
      mock: isMock,
      passMark: getPassMark(questions),
      rematch: Boolean(last && !last.passed),
    },
    plusRequired: false,
  };
}
