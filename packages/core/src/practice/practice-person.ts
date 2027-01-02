import { PRACTICE_MOODS } from "@zoonk/ai/tasks/practice/practice-turn";
import { z } from "zod";

export {
  type PracticeFaceName,
  type PracticeLook,
  type PracticePerson,
} from "@zoonk/ai/tasks/practice/practice-page";

/** How the talk is going for them, which is all a page knows of what our rules made of it. */
export const moodSchema = z.enum(PRACTICE_MOODS);

export type PracticeMood = z.output<typeof moodSchema>;
