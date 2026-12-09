import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const chapterAreaSchema = z
  .object({
    area: z.string().meta({ description: "The exam subject, as the course page names it" }),
    chapterId: uuidSchema(),
  })
  .meta({ id: "CourseChapterArea" });

export const coursePlanExampleSchema = z
  .object({
    chapterAreas: z
      .array(chapterAreaSchema)
      .nullable()
      .meta({
        description:
          "The exam subject of each of the course's chapters; null unless every chapter of an exam course has one",
      }),
    exam: z
      .object({
        days: z.array(z.iso.date()).min(1),
        daysLeft: z.int().nonnegative(),
        estimated: z.boolean(),
        timeZone: z.string(),
      })
      .nullable(),
  })
  .meta({ id: "CoursePlanExample" });

export type CoursePlanExample = z.infer<typeof coursePlanExampleSchema>;
