import "server-only";
import { type Goal, type StudySessionBlock } from "@zoonk/db";
import {
  findUnitScenario,
  getScenarioRegion,
} from "../../language/conversations/_utils/conversation-scenario";
import { readBlockPayload } from "../block-payload";

export async function withUnitCallScenario(block: StudySessionBlock, goal: Goal | null) {
  if (block.kind !== "checkpoint") {
    return block;
  }

  const payload = readBlockPayload(block);
  const { checkpoint } = payload;
  const unitCall = checkpoint?.unitCall;

  if (!unitCall || !checkpoint.callLevel || unitCall.characterName) {
    return block;
  }

  const scenario = await findUnitScenario({
    chapterId: unitCall.chapterId,
    level: checkpoint.callLevel,
    targetRegion: checkpoint.callRegion ?? getScenarioRegion(goal),
  });

  if (!scenario) {
    return block;
  }

  return {
    ...block,
    payload: {
      ...payload,
      checkpoint: {
        ...checkpoint,
        unitCall: {
          ...unitCall,
          characterName: scenario.character.name,
          scenarioTitle: scenario.title,
        },
      },
    },
  };
}
