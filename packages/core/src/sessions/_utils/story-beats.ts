import { type NextLevelOffer } from "../../goals/next-level-offer-contract";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";
import { type StoryFacts } from "../story-facts";

const BEAT_ORDER: Readonly<Record<StoryBeat["kind"], number>> = {
  block: 7,
  certificate: 6,
  done: 0,
  duelOutcome: 0,
  energy: 3,
  level: 2,
  milestone: 5,
  missions: 4,
  nextLevel: 9,
  stageWon: 8,
  week: 1,
};

/** The order every story plays in, whenever its beats were earned or added. */
export function inStoryOrder(beats: readonly (StoryBeat | null | undefined)[]): StoryBeat[] {
  return beats
    .filter((beat) => beat !== null && beat !== undefined)
    .toSorted((first, second) => BEAT_ORDER[first.kind] - BEAT_ORDER[second.kind]);
}

/** What a finish ended: its stage, or else its block, then where a finished goal goes on. */
export function getEndingBeats({
  completionId,
  facts: { finishedBlock, stageWon },
  offer,
}: {
  completionId: string;
  facts: Pick<StoryFacts, "finishedBlock" | "stageWon">;
  offer?: NextLevelOffer | null;
}): StoryBeat[] {
  return [
    stageWon ?? finishedBlock,
    offer && { id: `nextLevel:${completionId}`, kind: "nextLevel" as const, offer },
  ].filter((beat) => beat !== undefined && beat !== null);
}

/** A skip that ended its block plays what the block earned, with nothing done of its own to open on. */
export function buildSkipStory({
  completionId,
  facts,
  offer,
}: {
  completionId: string;
  facts: Pick<StoryFacts, "finishedBlock">;
  offer?: NextLevelOffer | null;
}): CompletionStory {
  return { beats: getEndingBeats({ completionId, facts, offer }), completionId, version: 1 };
}
