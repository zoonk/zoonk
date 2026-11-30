import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const studyMapRefSchema = z.object({
  chapterId: uuidSchema().describe("The chapter the mind map is filed under."),
  lessonId: uuidSchema().nullable().describe("The lesson's id, or null for a chapter map."),
});

export type StudyMapRef = z.infer<typeof studyMapRefSchema>;
