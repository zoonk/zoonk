import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { getPlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { loadCheckpointCandidates } from "./_utils/checkpoint-candidates";
import {
  type ChallengeQuestionsRequest,
  claimWriting,
  loadChallengeContext,
  toSkillsKey,
} from "./challenge-questions";
import { getBossQuestionSkills } from "./checkpoint-minutes";
import { getBossSkillIds, planChallengeWrites } from "./checkpoint-rules";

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

  const { graphSkills, itemSkillIds, listeningSkillIds, skills } = await loadChallengeContext({
    goal,
    items,
  });

  return getBossQuestionSkills({
    listeningSkillIds,
    skillIds: getBossSkillIds({ boss: item, graphSkills, itemSkillIds, items, skills }),
  }).skillIds;
}

/**
 * The questions a stop's fight or practice still needs written, for a learner's start that found too
 * few. `targetId` names the stop, so its writing is claimed once. Null when there's nothing to write,
 * the goal has no writer or the claim is refused: the stop then starts with the questions there are.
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

  const listening = await loadListeningSkillIds(goal.id);
  const written = skillIds.filter((skillId) => !listening.has(skillId));

  if (written.length === 0) {
    return null;
  }

  const { userId } = goal;

  const candidates = await loadCheckpointCandidates({
    examBlueprintId: goal.examBlueprintId,
    skillIds: written,
    userId,
  });

  const writes = planChallengeWrites(
    written.map((skillId) => ({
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
    key: toSkillsKey(written),
    quickFormat: getPlacementQuickFormat(await loadExamStructure(goal)),
    status: "start",
    writes,
  };
}
