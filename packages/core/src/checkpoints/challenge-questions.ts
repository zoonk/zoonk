import { createHash } from "node:crypto";
import "server-only";
import { type Goal, type PlanItem, prisma } from "@zoonk/db";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { claimUsageFor } from "../entitlements/claim-usage";
import { type RefusedUsage } from "../entitlements/contract";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import {
  type PlacementQuickFormat,
  getPlacementQuickFormat,
} from "../learner/placement/placement-quick-format";
import { parsePlanGraph, parsePlanPhases } from "../plans/planner/plan-state";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { getSkippedSkillIds } from "../sessions/_utils/review-skills";
import { needsPlus } from "./_utils/challenge-plus";
import { loadCheckpointCandidates } from "./_utils/checkpoint-candidates";
import { findOwnedChallenge } from "./_utils/owned-challenge";
import {
  type ChallengeQuestionWrite,
  getBossSkillIds,
  planChallengeWrites,
} from "./checkpoint-rules";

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

export function loadAskedSkillIds({
  context,
  item,
}: {
  context: ChallengeContext;
  item: PlanItem;
}): string[] {
  const { graphSkills, itemSkillIds, items, listeningSkillIds, skills } = context;

  return getBossSkillIds({ boss: item, graphSkills, itemSkillIds, items, skills }).filter(
    (skillId) => !listeningSkillIds.has(skillId),
  );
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
  userId,
}: {
  context: ChallengeContext;
  goal: Goal;
  item: PlanItem;
  userId: string;
}): Promise<{ key: string; writes: ChallengeQuestionWrite[] }> {
  const skillIds = loadAskedSkillIds({ context, item });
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
  const { key, writes } = await planWrites({ context, goal, item, userId });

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
