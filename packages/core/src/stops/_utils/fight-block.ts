import "server-only";
import { type Goal } from "@zoonk/db";
import { findLastCheckpointResult } from "../../checkpoints/_utils/checkpoint-results";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import { FIGHT_QUESTIONS, getPassMark } from "../../checkpoints/checkpoint-rules";
import { loadFightSkillIds } from "../../checkpoints/stop-questions";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import {
  findUnitScenario,
  getScenarioRegion,
} from "../../language/conversations/_utils/unit-scenario";
import { getUnitCallMinutes } from "../../language/conversations/conversation-rules";
import { type PathItem } from "../../plans/path/path-item";
import { findClosedStage } from "../../plans/path/stages";
import { toBlockPayload } from "../../sessions/block-payload";
import { type StopBlockPlan, type StopInput, getAskedLessonIds } from "./stop-block-plan";

export async function planUnitCall({
  goal,
  item,
}: {
  goal: Goal;
  item: PathItem;
}): Promise<StopBlockPlan> {
  const { chapterId } = item;
  const { targetLanguage } = goal;

  if (!chapterId || !targetLanguage) {
    return { status: "gone" };
  }

  const level = await getSpeakingLevel({ goal, targetLanguage, userId: goal.userId });
  const region = getScenarioRegion(goal);
  const scenario = await findUnitScenario({ chapterId, level, targetRegion: region });
  const minutes = getUnitCallMinutes(level);

  return {
    block: {
      canDo: null,
      estimatedMinutes: minutes,
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          call: true,
          callLevel: level,
          callRegion: region,
          kind: "weekly",
          mock: false,
          passMark: 0,
          rematch: false,
          timeLimitMinutes: null,
          unitCall: {
            chapterId,
            minutes,
            ...(scenario && {
              characterName: scenario.character.name,
              scenarioTitle: scenario.title,
            }),
          },
        },
        planItemId: item.id,
        planItemKey: item.key,
      }),
    },
    starts: false,
    status: "ready",
  };
}

export async function planFight({
  facts,
  goal,
  item,
  lessons,
}: StopInput & { item: PathItem; lessons: readonly PathItem[] }): Promise<StopBlockPlan> {
  const [skillIds, last] = await Promise.all([
    loadFightSkillIds({
      goal,
      graph: facts.graph,
      items: facts.items,
      lessonIds: getAskedLessonIds(lessons),
      settings: facts.settings,
      stageId: item.stageId,
    }),
    item.id ? findLastCheckpointResult({ planItemId: item.id, userId: goal.userId }) : null,
  ]);

  return {
    block: {
      canDo: null,
      estimatedMinutes: getCheckpointMinutes(FIGHT_QUESTIONS),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: findClosedStage({ items: facts.items, key: item.key })?.isLast
            ? "finalBoss"
            : "boss",
          mock: false,
          passMark: getPassMark(FIGHT_QUESTIONS),
          rematch: Boolean(last && !last.passed),
          timeLimitMinutes: null,
        },
        planItemId: item.id,
        planItemKey: item.key,
        skillIds,
      }),
    },
    starts: true,
    status: "ready",
  };
}
