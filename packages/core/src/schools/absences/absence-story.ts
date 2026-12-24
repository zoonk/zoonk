import { z } from "zod";
import { ABSENCE_ANSWERS } from "../messages/message-asks";

/**
 * `Absence.story`, oldest first. `answered`: a family said something. `alarm`: they didn't know. `told`: someone
 * at school heard of the alarm, or that the family wrote. `calling`: they're on it. `found`: where the child was. `here`: the class saw them.
 */
const storySchema = z.array(
  z.object({
    at: z.coerce.date(),
    choice: z.enum(ABSENCE_ANSWERS).nullable().optional(),
    personId: z.string().nullable(),
    step: z.enum(["alarm", "answered", "calling", "explained", "found", "here", "told"]),
    /** Sealed. */
    words: z.string().nullable().optional(),
  }),
);

export type StoryStep = z.output<typeof storySchema>[number];

export function readStory(stored: unknown): StoryStep[] {
  return storySchema.parse(stored);
}
