import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const coursePathEstimateResponseSchema = z
  .object({
    chapters: z.array(
      z
        .object({ chapterId: uuidSchema(), lessons: z.int().nonnegative() })
        .meta({ id: "CoursePathEstimateChapter" }),
    ),
    lessons: z.int().nonnegative().meta({ description: "Distinct lessons in the public course" }),
  })
  .meta({ id: "CoursePathEstimate" })
  .nullable();
