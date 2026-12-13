import { type StoryBeat, storyBeatSchema } from "@zoonk/core/sessions/completion-story-contract";
import { type z } from "zod";

export const studyWeekBeatSchema = storyBeatSchema.options[8].meta({
  id: "StudyWeekBeat",
}) satisfies z.ZodType<Extract<StoryBeat, { kind: "week" }>>;
