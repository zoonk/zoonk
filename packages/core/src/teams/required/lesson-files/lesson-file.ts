import { z } from "zod";
import {
  drawingFields,
  writtenScreensFields,
} from "../../../content-fixes/handlers/lesson-screens/schema";

const screenSchema = writtenScreensFields.screens
  .unwrap()
  .element.extend({ covers: z.array(z.string()).min(1).optional() });

const questionsSchema = z.strictObject({
  ideas: writtenScreensFields.ideas,
  screens: z.array(screenSchema).min(1),
});

/** Taught on a drawing. `covers` says which lines of the card a part of its words teaches, such as `cases.0`. */
const lessonSchema = z.strictObject({
  covers: z.record(z.string(), z.array(z.string()).min(1)),
  drawn: z.strictObject(drawingFields),
  lesson: z.int().min(1),
});

export const lessonFileSchema = z.strictObject({
  card: z.string(),
  language: z.string(),
  lessons: z.array(lessonSchema),
  questions: questionsSchema,
});

export type LessonFile = z.infer<typeof lessonFileSchema>;
export type FileLesson = z.infer<typeof lessonSchema>;
export type LastQuestions = z.infer<typeof questionsSchema>;

export function toScreenList({ ideas, screens }: LastQuestions) {
  return { ideas, screens: screens.map(({ covers: _covers, ...screen }) => screen) };
}
