import { type LessonFit } from "@zoonk/core/view-models/onboarding/get-lesson-fit";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const lessonFitSchema = z
  .object({
    chapter: z.object({
      id: uuidSchema(),
      lessonCount: z.int().min(0),
      lessonNumber: z
        .int()
        .min(0)
        .meta({ description: "The lesson's place in its chapter, from 1" }),
      title: z.string(),
    }),
    course: z
      .object({
        id: uuidSchema(),
        startChapterId: uuidSchema()
          .nullable()
          .meta({
            description:
              "Where \"Build my plan\" starts the course: this lesson's chapter, or null for the course's beginning (POST /courses/{courseId}/goals with it)",
          }),
        title: z.string(),
      })
      .nullable()
      .meta({ description: "The public course the chapter is part of; null outside one" }),
  })
  .meta({
    description:
      'Where a public lesson fits, for the end of a guest\'s lesson: its chapter and place in it, and the course "Build my plan" starts',
    id: "LessonFit",
  }) satisfies z.ZodType<LessonFit>;
