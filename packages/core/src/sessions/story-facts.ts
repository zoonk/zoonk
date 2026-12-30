import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import {
  type CompletionStory,
  blockBeatSchema,
  doneBeatSchema,
  duelOutcomeBeatSchema,
  stageWonBeatSchema,
} from "./completion-story-contract";

export const storyProgressSchema = z.object({
  brainPower: brainPowerRewardSchema,
  energy: brainPowerRewardSchema,
});

export const storyFactsSchema = storyProgressSchema.extend({
  certificateCodes: z.array(z.string()).optional(),
  /** The finish's row in the ledger, when that row keeps neither its block's id nor its run's. */
  eventId: uuidSchema().optional(),
  /** The block this finish left with no stop to do, unless it completed the stage too. */
  finishedBlock: blockBeatSchema.optional(),
  finishedGoalId: uuidSchema().optional(),
  glasses: z.array(z.string()).optional(),
  opening: z.union([doneBeatSchema, duelOutcomeBeatSchema]),
  progress: z.array(storyProgressSchema).optional(),
  stageWon: stageWonBeatSchema.optional(),
});

export type StoryFacts = z.infer<typeof storyFactsSchema>;

export function doneBeat({
  brainPower,
  completionId,
  correct,
  easier = false,
  netScore = null,
  taskKind,
  total,
}: Pick<
  Extract<StoryFacts["opening"], { kind: "done" }>,
  "brainPower" | "correct" | "taskKind" | "total"
> & { completionId: string; easier?: boolean; netScore?: number | null }): Extract<
  StoryFacts["opening"],
  { kind: "done" }
> {
  // A written answer has a grade of its own, never a right or wrong.
  const counted = taskKind !== "produce";

  return {
    brainPower,
    correct: counted ? correct : 0,
    ...(easier && { easier }),
    id: `done:${completionId}`,
    kind: "done",
    netScore,
    stage: null,
    taskKind,
    total: counted ? total : 0,
  };
}

export function basicStory({
  completionId,
  opening,
}: {
  completionId: string;
  opening: StoryFacts["opening"];
}): CompletionStory {
  return { beats: [opening], completionId, version: 1 };
}
