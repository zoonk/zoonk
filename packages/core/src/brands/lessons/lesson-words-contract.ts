import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const lessonWordsSchema = z
  .object({
    code: z
      .string()
      .meta({ description: "Every word only its code has, each once. It finds the lesson last" }),
    id: uuidSchema(),
    lines: z
      .array(z.string())
      .meta({ description: "What its screens say, in order, to show where a search found it" }),
    words: z.string().meta({ description: "Every word of `lines`, each once, to find it by" }),
  })
  .meta({ id: "CompanyLessonWords" });

export type LessonWords = z.infer<typeof lessonWordsSchema>;
