import {
  coursePlanEstimateInputSchema,
  coursePlanEstimateSchema,
} from "@zoonk/core/catalog/course-estimate-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const courseEstimateQuerySchema = z
  .object({
    dailyMinutes: z.coerce.number().pipe(coursePlanEstimateInputSchema.shape.dailyMinutes),
    studyDays: z
      .string()
      .regex(/^[0-6](?:,[0-6])*$/u)
      .meta({
        description:
          "Unique study weekdays separated by commas, Sunday 0 to Saturday 6; for example 1,2,3,4,5",
      }),
    targetDate: coursePlanEstimateInputSchema.shape.targetDate,
  })
  .strict();

export const courseEstimateResponseSchema = coursePlanEstimateSchema.nullable();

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
