import { createHash } from "node:crypto";
import "server-only";
import { type Goal, type PlanItem, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { claimUsageFor } from "../entitlements/claim-usage";
import { type RefusedUsage } from "../entitlements/contract";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { findGoalFor, getAnswerTimeZone } from "../learner/_utils/owned-goal";
import {
  type PlacementQuickFormat,
  getPlacementQuickFormat,
} from "../learner/placement/placement-quick-format";
import { getWeeklyActivity } from "../plans/_utils/selected-item-contract";
import { parsePlanGraph, parsePlanPhases } from "../plans/planner/plan-state";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { loadExamPrepAccess } from "../sessions/_utils/load-exam-access";
import { getSkippedSkillIds } from "../sessions/_utils/review-skills";
import { needsPlus } from "./_utils/challenge-plus";
import { isChallengeReached } from "./_utils/challenge-reach";
import { loadCheckpointCandidates } from "./_utils/checkpoint-candidates";
import { findNextWeeklyItem, loadWeekSkillIds } from "./_utils/load-weekly-challenge";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import {
  type ChallengeQuestionWrite,
  WEEKLY_TRICKSTER_QUESTIONS,
  getBossSkillIds,
  planChallengeWrites,
} from "./checkpoint-rules";

const BOSS_AHEAD_DAYS = 7;

const WEEKLY_AHEAD_DAYS = 1;

type ChallengeAnalytics = {
  distinctId: string;
  goalId: string;
  platform: AnalyticsPlatform | null;
};

type ChallengeQuestionsWrite = {
  key: string;
  later: boolean;
  planItemId: string;
  writes: ChallengeQuestionWrite[];
};

type Refused = { decision: RefusedUsage; status: "refused" };
type NotOwned = { status: "notFound" } | { status: "unauthorized" };

/** On start, the caller must write writes in quickFormat, then start the challenge again. */
export type ChallengeQuestionsRequest =
  | NotOwned
  | Refused
  | { status: "plusRequired" }
  | { status: "ready" }
  | (Omit<ChallengeQuestionsWrite, "later" | "planItemId"> & {
      analytics: ChallengeAnalytics;
      quickFormat: PlacementQuickFormat;
      status: "start";
    });

export type UpcomingChallengeQuestionsRequest =
  | NotOwned
  | Refused
  | { status: "ready" }
  | {
      analytics: ChallengeAnalytics;
      challenges: ChallengeQuestionsWrite[];
      quickFormat: PlacementQuickFormat;
      status: "start";
    };

type ChallengeContext = Awaited<ReturnType<typeof loadChallengeContext>>;

export async function loadChallengeContext({ goal, items }: { goal: Goal; items: PlanItem[] }) {
  const [plan, goalPlan, listeningSkillIds, structure] = await Promise.all([
    prisma.plan.findUnique({
      select: { graph: true, phases: true, settings: true },
      where: { goalId: goal.id },
    }),
    loadGoalPlan(goal.id),
    loadListeningSkillIds(goal.id),
    loadExamStructure(goal),
  ]);

  const graph = parsePlanGraph(plan?.graph);
  const skipped = getSkippedSkillIds({ graph, settings: plan?.settings });

  return {
    goal,
    graphSkills: graph.skills,
    itemSkillIds: new Map(goalPlan.items.map((item) => [item.id, item.skillIds])),
    items,
    listeningSkillIds,
    phases: parsePlanPhases(plan?.phases),
    quickFormat: getPlacementQuickFormat(structure),
    skills: goalPlan.skills.filter((skill) => !skipped.has(skill.id)),
  };
}

export async function loadAskedSkillIds({
  context,
  item,
  now,
  userId,
}: {
  context: ChallengeContext;
  item: PlanItem;
  now: Date;
  userId: string;
}): Promise<string[]> {
  const { goal, graphSkills, itemSkillIds, items, listeningSkillIds, phases, skills } = context;

  if (item.kind === "checkpoint") {
    const textSkillIds = skills.flatMap((skill) =>
      listeningSkillIds.has(skill.id) ? [] : [skill.id],
    );

    return loadWeekSkillIds({ now, skillIds: textSkillIds, userId });
  }

  return getBossSkillIds({
    boss: item,
    graphSkills,
    itemSkillIds,
    items,
    phases,
    skills,
    targetDate: goal.targetDate,
  }).filter((skillId) => !listeningSkillIds.has(skillId));
}

const KEY_LENGTH = 32;

export function toSkillsKey(skillIds: readonly string[]): string {
  return createHash("sha256")
    .update(skillIds.toSorted().join(","))
    .digest("hex")
    .slice(0, KEY_LENGTH);
}

async function planWrites({
  context,
  goal,
  item,
  now,
  userId,
}: {
  context: ChallengeContext;
  goal: Goal;
  item: PlanItem;
  now: Date;
  userId: string;
}): Promise<{ key: string; writes: ChallengeQuestionWrite[] }> {
  const skillIds = await loadAskedSkillIds({ context, item, now, userId });
  const key = toSkillsKey(skillIds);

  if (skillIds.length === 0) {
    return { key, writes: [] };
  }

  const candidates = await loadCheckpointCandidates({
    examBlueprintId: goal.examBlueprintId,
    skillIds,
    userId,
  });

  const writes = planChallengeWrites(
    skillIds.map((skillId) => ({
      questions: candidates.filter((candidate) => candidate.skillId === skillId).length,
      skillId,
    })),
    getWeeklyActivity(item) === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
  );

  return { key, writes };
}

export async function claimWriting({
  planItemId,
  userId,
}: {
  planItemId: string;
  userId: string;
}): Promise<NotOwned | Refused | null> {
  const decision = await claimUsageFor({ kind: "assist", targetId: planItemId, userId });

  if (decision.status === "unauthorized") {
    return decision;
  }

  return decision.status === "allowed" ? null : { decision, status: "refused" };
}

function needsNoWriting({ goal, item }: { goal: Goal; item: PlanItem }): boolean {
  return goal.kind === "language" || item.kind === "mock" || item.status !== "todo";
}

/** Learner POSTs only; claims AI help once per challenge and refuses challenges gated by Plus. */
export async function requestChallengeQuestions({
  planItemId,
}: {
  planItemId: string;
}): Promise<ChallengeQuestionsRequest> {
  const owned = await findOwnedChallenge({ planItemId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, item, items, userId } = owned.challenge;

  if (await needsPlus(owned.challenge)) {
    return { status: "plusRequired" };
  }

  if (needsNoWriting({ goal, item })) {
    return { status: "ready" };
  }

  const context = await loadChallengeContext({ goal, items });
  const { key, writes } = await planWrites({ context, goal, item, now: new Date(), userId });

  if (writes.length === 0) {
    return { status: "ready" };
  }

  const refused = await claimWriting({ planItemId: item.id, userId });

  if (refused) {
    return refused;
  }

  return {
    analytics: { distinctId: userId, goalId: goal.id, platform: await getRequestPlatform() },
    key,
    quickFormat: context.quickFormat,
    status: "start",
    writes,
  };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function isDueBy({ days, item, today }: { days: number; item: PlanItem; today: Date }) {
  return item.scheduledFor !== null && item.scheduledFor <= addDays(today, days);
}

type UpcomingInput = { includesMockExams: boolean; items: readonly PlanItem[]; today: Date };

function findUpcomingChallenges({ includesMockExams, items, today }: UpcomingInput) {
  const bosses = items.filter(
    (item) =>
      item.kind === "boss" &&
      item.status === "todo" &&
      isDueBy({ days: BOSS_AHEAD_DAYS, item, today }),
  );

  const weekly = findNextWeeklyItem({ includesMockExams, items, today });

  const mixed =
    weekly?.kind === "checkpoint" && isDueBy({ days: WEEKLY_AHEAD_DAYS, item: weekly, today })
      ? [weekly]
      : [];

  return [...bosses, ...mixed];
}

function isLater({
  context,
  item,
  today,
}: {
  context: ChallengeContext;
  item: PlanItem;
  today: Date;
}): boolean {
  return item.kind === "boss"
    ? !isChallengeReached({ boss: item, items: context.items })
    : !isDueBy({ days: 0, item, today });
}

/** Internal, for a session's preparation: `userId` must come from the learner's own write. Each challenge claims AI help once, and guests request writing on Start instead. */
export async function requestUpcomingChallengeQuestionsFor({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<UpcomingChallengeQuestionsRequest> {
  const owned = await findGoalFor({ goalId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned;

  if (goal.kind === "language" || goal.status !== "active") {
    return { status: "ready" };
  }

  const now = new Date();
  const timeZone = getAnswerTimeZone({ goal, timeZone: null });
  const today = getDateInTimeZone({ date: now, timeZone });
  const { includesMockExams } = await loadExamPrepAccess({ goal });

  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { plan: { goalId } },
  });

  const upcoming = findUpcomingChallenges({ includesMockExams, items, today });

  if (upcoming.length === 0) {
    return { status: "ready" };
  }

  const context = await loadChallengeContext({ goal, items });

  const planned = await Promise.all(
    upcoming.map(async (item) => ({
      later: isLater({ context, item, today }),
      planItemId: item.id,
      ...(await planWrites({ context, goal, item, now, userId })),
    })),
  );

  const challenges = planned.filter((challenge) => challenge.writes.length > 0);

  if (challenges.length === 0) {
    return { status: "ready" };
  }

  const claims = await Promise.all(
    challenges.map((challenge) => claimWriting({ planItemId: challenge.planItemId, userId })),
  );

  const allowed = challenges.filter((_, index) => claims[index] === null);
  const refused = claims.find((claimed) => claimed !== null);

  if (allowed.length === 0 && refused) {
    return refused;
  }

  return {
    analytics: { distinctId: userId, goalId, platform: null },
    challenges: allowed,
    quickFormat: context.quickFormat,
    status: "start",
  };
}
