import { z } from "zod";
import { writtenScreensFields } from "../../../content-fixes/handlers/lesson-screens/schema";

const screenSchema = writtenScreensFields.screens
  .unwrap()
  .element.extend({ covers: z.array(z.string()).min(1).optional() });

const lessonSchema = z.strictObject({
  ideas: writtenScreensFields.ideas,
  screens: z.array(screenSchema).min(1),
});

export const lessonFileSchema = z.strictObject({
  card: z.string(),
  language: z.string(),
  lessons: z.array(lessonSchema.extend({ lesson: z.int().min(1) })),
  questions: lessonSchema,
});

export type LessonFile = z.infer<typeof lessonFileSchema>;
export type FileLesson = z.infer<typeof lessonSchema>;

export function toScreenList({ ideas, screens }: FileLesson) {
  return { ideas, screens: screens.map(({ covers: _covers, ...screen }) => screen) };
}
