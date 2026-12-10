import "server-only";
import { findLastCheckpointResult } from "../../checkpoints/_utils/checkpoint-results";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import { CHECKPOINT_QUESTIONS, getPassMark } from "../../checkpoints/checkpoint-rules";
import { loadBossSkillIds } from "../../checkpoints/stop-questions";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import {
  findUnitScenario,
  getScenarioRegion,
} from "../../language/conversations/_utils/unit-scenario";
import {
  CHECKPOINT_CALL_BLOCK_MINUTES,
  getUnitCallMinutes,
} from "../../language/conversations/conversation-rules";
import { type PathItem } from "../../plans/path/path-items";
import { toBlockPayload } from "../../sessions/block-payload";
import { type StopBlockPlan, type StopInput } from "./stop-blocks";

type EventInput = Pick<StopInput, "facts" | "goal"> & { event: PathItem; planItemId: string };

/** The call that ends a language unit: a conversation on the unit's own scenario, at the learner's level. */
async function planUnitCall({ event, goal, planItemId }: EventInput): Promise<StopBlockPlan> {
  const { chapterId } = event;
  const { targetLanguage } = goal;

  if (!chapterId || !targetLanguage) {
    return { status: "nothing" };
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
          phase: null,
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
        planItemId,
        planItemKey: event.key,
        title: event.title,
      }),
    },
    starts: false,
    status: "ready",
  };
}

/** A phase's challenge: the Trickster's bigger fight, or a language goal's phase call. */
async function planPhaseChallenge({
  event,
  facts,
  goal,
  planItemId,
}: EventInput): Promise<StopBlockPlan> {
  const later = facts.items.slice(facts.items.indexOf(event) + 1);
  const lastPhase = Math.max(...facts.items.map((item) => item.phase));
  const final = event.phase === lastPhase && !later.some((item) => item.kind === "boss");
  const isCall = goal.kind === "language";

  const [skillIds, last] = await Promise.all([
    isCall ? [] : loadBossSkillIds({ goal, planItemId }),
    findLastCheckpointResult({ planItemId, userId: goal.userId }),
  ]);

  return {
    block: {
      canDo: null,
      estimatedMinutes: isCall
        ? CHECKPOINT_CALL_BLOCK_MINUTES
        : getCheckpointMinutes(CHECKPOINT_QUESTIONS),
      kind: "checkpoint",
      lessonId: null,
      payload: toBlockPayload({
        checkpoint: {
          kind: final ? "finalBoss" : "boss",
          mock: false,
          passMark: isCall ? 0 : getPassMark(CHECKPOINT_QUESTIONS),
          phase: event.phase,
          rematch: Boolean(last && !last.passed),
          timeLimitMinutes: null,
        },
        planItemId,
        planItemKey: event.key,
        skillIds,
        title: event.title,
      }),
    },
    starts: !isCall,
    status: "ready",
  };
}

/** The block of the path's own event a set ends on, served as its plan item. */
export function planPhaseEvent({ facts, goal, stop }: StopInput): Promise<StopBlockPlan> {
  const event = facts.items.find(
    (item) => item.key === stop.key && (item.kind === "boss" || item.kind === "checkpoint"),
  );

  const planItemId = stop.planItemId ?? event?.id ?? null;

  if (!event || !planItemId) {
    return Promise.resolve({ status: "nothing" });
  }

  const input = { event, facts, goal, planItemId };
  return event.kind === "checkpoint" ? planUnitCall(input) : planPhaseChallenge(input);
}
