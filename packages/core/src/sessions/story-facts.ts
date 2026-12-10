import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import {
  type CompletionStory,
  chapterBeatSchema,
  doneBeatSchema,
  duelOutcomeBeatSchema,
  setDoneBeatSchema,
} from "./completion-story-contract";

export const storyProgressSchema = z.object({
  brainPower: brainPowerRewardSchema,
  energy: brainPowerRewardSchema,
});

const finishedSetSchema = setDoneBeatSchema.omit({ id: true, kind: true });

export const storyFactsSchema = storyProgressSchema.extend({
  certificateCodes: z.array(z.string()).optional(),
  chapter: chapterBeatSchema.optional(),
  /** The finish's row in the ledger, when that row keeps neither its block's id nor its run's. */
  eventId: uuidSchema().optional(),
  /** The goal this finish left with no lesson to study and no challenge to win. */
  finishedGoalId: uuidSchema().optional(),
  /** The set this finish left with no stop to do. */
  finishedSet: finishedSetSchema.optional(),
  glasses: z.array(z.string()).optional(),
  opening: z.union([doneBeatSchema, duelOutcomeBeatSchema]),
  progress: z.array(storyProgressSchema).optional(),
});

export type StoryFacts = z.infer<typeof storyFactsSchema>;
export type FinishedSet = z.infer<typeof finishedSetSchema>;

export function doneBeat({
  brainPower,
  completionId,
  correct,
  netScore = null,
  seconds = null,
  taskKind,
  total,
}: Pick<
  Extract<StoryFacts["opening"], { kind: "done" }>,
  "brainPower" | "correct" | "taskKind" | "total"
> & { completionId: string; netScore?: number | null; seconds?: number | null }): Extract<
  StoryFacts["opening"],
  { kind: "done" }
> {
  return {
    brainPower,
    correct,
    id: `done:${completionId}`,
    kind: "done",
    netScore,
    seconds,
    taskKind,
    total,
  };
}

export function basicStory({
  chapter,
  completionId,
  opening,
}: {
  chapter?: { chapterId: string; title: string } | null;
  completionId: string;
  opening: StoryFacts["opening"];
}): CompletionStory {
  return {
    beats: [
      opening,
      ...(chapter
        ? [
            {
              chapterId: chapter.chapterId,
              id: `chapter:${completionId}:${chapter.chapterId}`,
              kind: "chapter" as const,
              title: chapter.title,
            },
          ]
        : []),
    ],
    completionId,
    version: 1,
  };
}
