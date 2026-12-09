import { libraryLessonCompletionSchema } from "@zoonk/core/lesson-player/contract";
import {
  missionMomentSchema,
  studyBlockCompletionSchema,
} from "@zoonk/core/sessions/completion-contract";
import {
  completionStorySchema,
  storyBeatSchema,
} from "@zoonk/core/sessions/completion-story-contract";
import { z } from "zod";

export const retiredCompletionFields = {
  alternativePosition: true,
  blocks: true,
  dayProgress: true,
  deferredLessonsCount: true,
  finishedChapterId: true,
  fullMeal: true,
  localDate: true,
  minutes: true,
  next: true,
  nextBlockId: true,
  reminderOffer: true,
  sessionBar: true,
  sessionCompleted: true,
} as const;

export const activityMissionsSchema = missionMomentSchema
  .omit({ fullMeal: true })
  .meta({ ...missionMomentSchema.meta() });

const [done, duel, level, energy, missions, ...remainingBeats] = storyBeatSchema.options;

const activityBeatSchema = z
  .discriminatedUnion("kind", [
    done,
    duel,
    level,
    energy,
    missions.omit({ bonus: true }),
    ...remainingBeats,
  ])
  .meta({ ...storyBeatSchema.meta() });

export const activityStorySchema = completionStorySchema
  .extend({ beats: z.array(activityBeatSchema) })
  .meta({ ...completionStorySchema.meta() });

export const blockCompletionResponseSchema = studyBlockCompletionSchema
  .omit(retiredCompletionFields)
  .extend({ story: activityStorySchema.optional() })
  .meta({ ...studyBlockCompletionSchema.meta() });

export const lessonCompletionResponseSchema = libraryLessonCompletionSchema
  .extend({
    story: activityStorySchema.optional(),
    studyBlock: blockCompletionResponseSchema.nullable(),
  })
  .meta({ ...libraryLessonCompletionSchema.meta() });
