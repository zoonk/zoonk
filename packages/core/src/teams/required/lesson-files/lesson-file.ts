import { z } from "zod";
import {
  drawingFields,
  writtenScreensFields,
} from "../../../content-fixes/handlers/lesson-screens/schema";

const screenSchema = writtenScreensFields.screens
  .unwrap()
  .element.extend({ covers: z.array(z.string()).min(1).optional() });

const lessonSchema = z.strictObject({
  ideas: writtenScreensFields.ideas,
  screens: z.array(screenSchema).min(1),
});

const place = { lesson: z.int().min(1) };

/** One taught on a drawing. `covers` says which lines of the card a part of its words teaches, such as `cases.0`. */
const drawnLessonSchema = z.strictObject({
  ...place,
  covers: z.record(z.string(), z.array(z.string()).min(1)),
  drawn: z.strictObject(drawingFields),
});

export const lessonFileSchema = z.strictObject({
  card: z.string(),
  language: z.string(),
  lessons: z.array(z.union([drawnLessonSchema, lessonSchema.extend(place)])),
  questions: lessonSchema,
});

export type LessonFile = z.infer<typeof lessonFileSchema>;
export type FileLesson = z.infer<typeof lessonSchema>;
export type DrawnFileLesson = z.infer<typeof drawnLessonSchema>;

export function toScreenList({ ideas, screens }: FileLesson) {
  return { ideas, screens: screens.map(({ covers: _covers, ...screen }) => screen) };
}
