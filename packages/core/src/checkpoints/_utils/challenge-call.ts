import "server-only";
import { prisma } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import {
  checkpointTopics,
  findCheckpointUnit,
} from "../../language/conversations/_utils/checkpoint-block";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import {
  findUnitScenario,
  getScenarioRegion,
} from "../../language/conversations/_utils/unit-scenario";
import {
  type ConversationScenario,
  conversationScenarioSchema,
} from "../../language/conversations/conversation-contract";
import { getCheckpointMinutes } from "../../language/conversations/conversation-rules";
import { type BlockCheckpoint } from "../../sessions/block-payload";
import { type ChallengeCall } from "../challenge-contract";
import { type OwnedChallenge } from "./owned-challenge";

function toGoals(scenario: ConversationScenario | null): ChallengeCall["goals"] {
  return scenario?.objectives.map(({ description, label }) => ({ description, label })) ?? null;
}

/** Resume with the call's original level and goals, even if the learner's level changed. */
async function findOpenedCall(blockId: string | null): Promise<ChallengeCall | null> {
  const opened = blockId
    ? await prisma.languageConversation.findUnique({
        select: {
          level: true,
          minutes: true,
          scenario: true,
          targetLanguage: true,
          titleSnapshot: true,
        },
        where: { studyBlockId: blockId },
      })
    : null;

  if (!opened || !isCefrLevel(opened.level)) {
    return null;
  }

  const scenario = conversationScenarioSchema.safeParse(opened.scenario);

  return {
    ...(scenario.success && { characterName: scenario.data.character.name }),
    goals: toGoals(scenario.success ? scenario.data : null),
    level: opened.level,
    minutes: opened.minutes,
    targetLanguage: opened.targetLanguage,
    title: opened.titleSnapshot,
  };
}

function describeUnit(
  unit: Awaited<ReturnType<typeof findCheckpointUnit>>,
  scenario: ConversationScenario | null,
) {
  if (scenario) {
    return { title: scenario.title };
  }

  return unit ? { title: unit.title, topics: checkpointTopics(unit) } : { title: null };
}

/** Read-only; returns null for challenges played with questions. */
export async function loadChallengeCall({
  blockId,
  call,
  challenge,
  checkpoint,
}: {
  blockId: string | null;
  call: boolean;
  challenge: OwnedChallenge;
  checkpoint?: BlockCheckpoint | null;
}): Promise<ChallengeCall | null> {
  const { goal, item, userId } = challenge;
  const { targetLanguage } = goal;

  if (!call || !targetLanguage) {
    return null;
  }

  const opened = await findOpenedCall(blockId);

  if (opened) {
    return opened;
  }

  const chapterId = checkpoint?.unitCall?.chapterId ?? checkpoint?.chapterId;

  const [unit, level] = await Promise.all([
    findCheckpointUnit({ chapterId, goal, planItemId: item.id }),
    checkpoint?.callLevel ?? getSpeakingLevel({ goal, targetLanguage, userId }),
  ]);

  const scenario = unit
    ? await findUnitScenario({
        chapterId: unit.chapterId,
        level,
        targetRegion: checkpoint?.callRegion ?? getScenarioRegion(goal),
      })
    : null;

  return {
    ...(chapterId && scenario && { characterName: scenario.character.name }),
    goals: toGoals(scenario),
    level,
    minutes: checkpoint?.unitCall?.minutes ?? getCheckpointMinutes(level),
    targetLanguage,
    ...describeUnit(unit, scenario),
  };
}
