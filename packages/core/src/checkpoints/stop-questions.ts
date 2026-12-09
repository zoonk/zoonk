import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { getPlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { loadCheckpointCandidates } from "./_utils/checkpoint-candidates";
import {
  type ChallengeQuestionsRequest,
  claimWriting,
  loadAskedSkillIds,
  loadChallengeContext,
  toSkillsKey,
} from "./challenge-questions";
import { planChallengeWrites } from "./checkpoint-rules";

/** The skills a phase's challenge asks about, for one started as a stop of its goal's set. */
export async function loadBossSkillIds({
  goal,
  planItemId,
}: {
  goal: Goal;
  planItemId: string;
}): Promise<string[]> {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { plan: { goalId: goal.id } },
  });

  const item = items.find((candidate) => candidate.id === planItemId);

  if (!item) {
    return [];
  }

  const context = await loadChallengeContext({ goal, items });
  return loadAskedSkillIds({ context, item, now: new Date(), userId: goal.userId });
}

/**
 * The questions a stop's fight still needs written, for a learner's start that found too few.
 * `targetId` names the stop's challenge, so its writing is claimed once. Null when there's nothing
 * to write or the claim is refused: the fight then starts with the questions there are.
 */
export async function requestStopQuestions({
  goal,
  platform,
  skillIds,
  target,
  targetId,
}: {
  goal: Goal;
  /** Where the learner's request came from; null for a preparation with no request. */
  platform: AnalyticsPlatform | null;
  skillIds: readonly string[];
  target: number;
  targetId: string;
}): Promise<Extract<ChallengeQuestionsRequest, { status: "start" }> | null> {
  if (skillIds.length === 0 || goal.kind === "language") {
    return null;
  }

  const { userId } = goal;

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
    target,
  );

  if (writes.length === 0 || (await claimWriting({ planItemId: targetId, userId }))) {
    return null;
  }

  return {
    analytics: { distinctId: userId, goalId: goal.id, platform },
    key: toSkillsKey(skillIds),
    quickFormat: getPlacementQuickFormat(await loadExamStructure(goal)),
    status: "start",
    writes,
  };
}
