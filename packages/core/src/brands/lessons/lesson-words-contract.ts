import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const lessonWordsSchema = z
  .object({
    id: uuidSchema(),
    words: z.string().meta({ description: "Every word its screens say, each once, to find it by" }),
  })
  .meta({ id: "CompanyLessonWords" });

export type LessonWords = z.infer<typeof lessonWordsSchema>;
