import { z } from "zod";
import { chapterViewSchema } from "../chapter/chapter-contract";

const pathChapterLessonSchema = chapterViewSchema.shape.lessons.element
  .extend({ plan: z.enum(["planned", "notPlanned"]) })
  .meta({ id: "PathChapterLesson" });

export const pathChapterViewSchema = chapterViewSchema
  .extend({ lessons: z.array(pathChapterLessonSchema) })
  .meta({ id: "PathGoalChapter" });

export type PathChapterView = z.infer<typeof pathChapterViewSchema>;
