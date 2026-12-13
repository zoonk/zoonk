import { type NextLevelOffer } from "../../sets/set-contract";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";
import { type FinishedSet } from "../story-facts";

const BEAT_ORDER: Readonly<Record<StoryBeat["kind"], number>> = {
  certificate: 6,
  chapter: 7,
  done: 0,
  duelOutcome: 0,
  energy: 3,
  level: 2,
  milestone: 5,
  missions: 4,
  nextLevel: 9,
  setDone: 8,
  week: 1,
};

/** The order every story plays in, whenever its beats were earned or added. */
export function inStoryOrder(beats: readonly (StoryBeat | null | undefined)[]): StoryBeat[] {
  return beats
    .filter((beat) => beat !== null && beat !== undefined)
    .toSorted((first, second) => BEAT_ORDER[first.kind] - BEAT_ORDER[second.kind]);
}

export function getSetBeats({
  completionId,
  finishedSet,
  offer,
}: {
  completionId: string;
  finishedSet?: FinishedSet;
  offer?: NextLevelOffer | null;
}): StoryBeat[] {
  return [
    ...(finishedSet
      ? [{ ...finishedSet, id: `setDone:${finishedSet.setId}`, kind: "setDone" as const }]
      : []),
    ...(offer ? [{ id: `nextLevel:${completionId}`, kind: "nextLevel" as const, offer }] : []),
  ];
}

/** A skip that finished its set plays what the set earned, with nothing done of its own to open on. */
export function buildSkipStory({
  finishedSet,
  offer,
}: {
  finishedSet: FinishedSet;
  offer?: NextLevelOffer | null;
}): CompletionStory {
  const completionId = finishedSet.setId;

  return { beats: getSetBeats({ completionId, finishedSet, offer }), completionId, version: 1 };
}
