import { getOwnBrainPower } from "../session/block-brain-power";
import { type StoryBeat, getBlockStoryBeats } from "../session/story/story-beats";
import { type DuelShowdownFacts } from "./duel-showdown";

function toDuelBeat({
  blockId,
  facts,
}: {
  blockId: string;
  facts: Omit<DuelShowdownFacts, "rematch">;
}): StoryBeat {
  return {
    answered: facts.answered,
    badgeId: facts.badge ? blockId : null,
    brainPower: facts.brainPower,
    correct: facts.correct,
    id: `duel:${blockId}`,
    kind: "duelOutcome",
    outcome: facts.outcome,
    passMark: facts.passMark,
    seconds: null,
    ...(facts.wins !== undefined && { wins: facts.wins }),
  };
}

export function getDuelResultBeats({
  blockId,
  completion,
  facts,
}: {
  blockId: string;
  completion: Parameters<typeof getBlockStoryBeats>[0]["result"] | null;
  facts: Omit<DuelShowdownFacts, "rematch">;
}): StoryBeat[] {
  const told = completion ? getBlockStoryBeats({ result: completion, taskKind: "checkpoint" }) : [];
  const opening = completion?.story?.beats[0];

  if (opening?.kind === "done" || opening?.kind === "duelOutcome") {
    return told;
  }

  if (!completion && facts.outcome === "won" && !facts.badge) {
    return [
      {
        brainPower: facts.brainPower,
        correct: facts.correct,
        id: `done:${blockId}`,
        kind: "done",
        netScore: null,
        seconds: null,
        taskKind: "checkpoint",
        total: facts.answered,
      },
    ];
  }

  return [toDuelBeat({ blockId, facts }), ...told.filter((beat) => beat.kind !== "done")];
}

export function getEarnedBrainPower({
  completion,
  savedBrainPower,
  won,
}: {
  completion: Parameters<typeof getOwnBrainPower>[0] | null;
  savedBrainPower: number;
  won: boolean;
}): number {
  if (completion) {
    return getOwnBrainPower(completion);
  }

  return won ? savedBrainPower : 0;
}
