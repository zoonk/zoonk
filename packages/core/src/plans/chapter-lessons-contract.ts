import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const chapterLessonChangeSchema = z
  .object({
    count: z
      .int()
      .positive()
      .meta({ description: "Lessons joining or leaving the plan, including finished lessons" }),
    kind: z.enum(["add", "undo"]),
    placement: z
      .enum(["chapter", "plan"])
      .meta({
        description: "The end of this chapter or unit, or the end of the plan for a new unit",
      }),
    quote: z.string().meta({ description: "Identifies this exact selection and plan revision" }),
  })
  .meta({ id: "ChapterLessonChange" });

export type ChapterLessonChange = z.infer<typeof chapterLessonChangeSchema>;

const SHA256_HEX_LENGTH = 64;

export const changeChapterLessonsSchema = z
  .object({ chapterId: uuidSchema(), quote: z.string().length(SHA256_HEX_LENGTH) })
  .strict()
  .meta({ id: "ChangeChapterLessons" });
