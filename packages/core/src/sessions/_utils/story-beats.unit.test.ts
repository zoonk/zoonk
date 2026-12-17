import { describe, expect, it } from "vitest";
import fixtures from "../../../fixtures/completion-stories.json";
import { completionStorySchema } from "../completion-story-contract";
import { inStoryOrder } from "./story-beats";

const STORIES = [
  fixtures["next-level"],
  fixtures["reminder-ask"],
  fixtures["stage-won-by-practice"],
  fixtures.certificate,
  fixtures["belt-milestone"],
  fixtures["all-missions"],
  fixtures["level-and-energy"],
];

describe(inStoryOrder, () => {
  it("plays the week right after the opening, and the finished block, the stage and the next level last", () => {
    const beats = STORIES.flatMap(({ story }) => completionStorySchema.parse(story).beats);
    const oneOfEach = [...new Map(beats.map((beat) => [beat.kind, beat])).values()];

    expect(inStoryOrder(oneOfEach.toReversed()).map((beat) => beat.kind)).toStrictEqual([
      "done",
      "week",
      "level",
      "energy",
      "missions",
      "milestone",
      "certificate",
      "block",
      "stageWon",
      "nextLevel",
    ]);
  });
});
