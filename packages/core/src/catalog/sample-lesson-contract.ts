import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const MAX_SAMPLE_LESSONS = 3;

export const SAMPLE_LESSON_KINDS = ["language", "exam", "learn"] as const;

const sampleLessonSchema = z
  .object({
    course: z
      .object({
        id: uuidSchema(),
        languageFlag: z
          .string()
          .nullable()
          .meta({
            description:
              "A language course's flag, as flag-icons names it (a country's two-letter code, or a region's: `es-ct`, `gb-wls`, `arab`); null for other courses",
          }),
        targetLanguage: z
          .string()
          .nullable()
          .meta({ description: "The language the course teaches; null for other courses" }),
        title: z.string(),
      })
      .meta({ description: "The course the lesson starts" }),
    kind: z
      .enum(SAMPLE_LESSON_KINDS)
      .meta({ description: "The kind of goal the course was picked for" }),
    lesson: z.object({
      id: uuidSchema().meta({
        description: "Start it at POST /v1/library/lessons/{lessonId}/starts",
      }),
      minutes: z.int().positive().meta({ description: "How long the lesson takes" }),
      title: z.string(),
    }),
  })
  .meta({ id: "SampleLesson" });

export type SampleLesson = z.infer<typeof sampleLessonSchema>;

export const sampleLessonsResponseSchema = z
  .object({
    lessons: z
      .array(sampleLessonSchema)
      .max(MAX_SAMPLE_LESSONS)
      .meta({ description: "Empty while the language has no written first lesson" }),
  })
  .meta({ id: "SampleLessons" });
