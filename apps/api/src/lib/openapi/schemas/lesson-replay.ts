import { CourseLevel } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { playableStepSchema } from "./library-lessons";

export const lessonReplaySchema = z.object({
  language: z.string(),
  lessonId: uuidSchema(),
  level: z.enum(CourseLevel),
  step: playableStepSchema,
  targetLanguage: z.string().nullable(),
});
