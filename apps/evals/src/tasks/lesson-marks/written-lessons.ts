import { z } from "zod";
import lessons from "./written-lessons.json" with { type: "json" };

const marksLessonSchema = z.object({
  ideas: z.array(z.object({ label: z.string().nullable(), text: z.string() })),
  language: z.string(),
  lessonTitle: z.string(),
  screens: z.array(
    z.object({
      hasVisual: z.boolean(),
      kind: z.enum(["explanation", "guess", "question", "workedExample"]),
      text: z.string(),
      title: z.string().nullable(),
    }),
  ),
});

export type MarksLessonId = keyof typeof lessons;

const MARKS_LESSONS = z.record(z.string(), marksLessonSchema).parse(lessons);

export function getMarksLesson(id: MarksLessonId) {
  const lesson = MARKS_LESSONS[id];

  if (!lesson) {
    throw new Error(`No written lesson ${id}`);
  }

  return lesson;
}
