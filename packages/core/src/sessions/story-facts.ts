import { z } from "zod";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import { type CompletionStory, storyBeatSchema } from "./completion-story-contract";

export const storyProgressSchema = z.object({
  brainPower: brainPowerRewardSchema,
  energy: brainPowerRewardSchema,
});

export const storyFactsSchema = storyProgressSchema.extend({
  certificateCodes: z.array(z.string()).optional(),
  chapter: storyBeatSchema.options[7].optional(),
  glasses: z.array(z.string()).optional(),
  opening: z.union([storyBeatSchema.options[0], storyBeatSchema.options[1]]),
  progress: z.array(storyProgressSchema).optional(),
});

export type StoryFacts = z.infer<typeof storyFactsSchema>;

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
