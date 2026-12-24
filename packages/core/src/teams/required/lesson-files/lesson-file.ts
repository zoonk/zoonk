import { z } from "zod";
import { writtenScreensFields } from "../../../content-fixes/handlers/lesson-screens/schema";

/** A screen as a content fix takes it, and which lines of the card it teaches or asks about. */
const screenSchema = writtenScreensFields.screens
  .unwrap()
  .element.extend({ covers: z.array(z.string()).min(1).optional() });

const lessonSchema = z.strictObject({
  ideas: writtenScreensFields.ideas,
  screens: z.array(screenSchema).min(1),
});

/** One language of a law's course as whoever writes it keeps it, outside the repository. */
export const lessonFileSchema = z.strictObject({
  card: z.string(),
  language: z.string(),
  lessons: z.array(lessonSchema.extend({ lesson: z.int().min(1) })),
  /** The last lesson: the questions about all of it. */
  questions: lessonSchema,
});

export type LessonFile = z.infer<typeof lessonFileSchema>;
export type FileLesson = z.infer<typeof lessonSchema>;

/** What a content fix writes of a lesson. */
export function toScreenList({ ideas, screens }: FileLesson) {
  return { ideas, screens: screens.map(({ covers: _covers, ...screen }) => screen) };
}
