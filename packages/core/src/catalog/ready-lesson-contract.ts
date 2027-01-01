import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { learnerLanguageSchema } from "../view-models/onboarding/learner-language-schema";

export const READY_LESSON_KINDS = ["language", "exam", "learn"] as const;

const MAX_READY_QUERY_LENGTH = 100;

const readyLessonSchema = z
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
      .enum(READY_LESSON_KINDS)
      .meta({ description: "The kind of goal that follows the course" }),
    lesson: z.object({
      id: uuidSchema().meta({
        description: "Start it at POST /v1/library/lessons/{lessonId}/starts",
      }),
      title: z.string(),
    }),
  })
  .meta({ id: "ReadyLesson" });

export type ReadyLesson = z.infer<typeof readyLessonSchema>;

type ReadyCursor = { id: string; title: string };

/** Where a page ends in title order: the last course read's title and id. */
export function readReadyCursor(cursor: string): ReadyCursor | null {
  const [title, id, ...rest] = Buffer.from(cursor, "base64url").toString("utf8").split("\n");
  return title !== undefined && id && isUuid(id) && rest.length === 0 ? { id, title } : null;
}

export function writeReadyCursor({ id, title }: ReadyCursor): string {
  return Buffer.from(`${title}\n${id}`, "utf8").toString("base64url");
}

export const readyLessonsQuerySchema = z
  .strictObject({
    cursor: z
      .string()
      .min(1)
      .refine((cursor) => readReadyCursor(cursor) !== null, "Not a page's `nextCursor`")
      .optional()
      .meta({ description: "`nextCursor` from the page before; left out for the first page" }),
    goalId: uuidSchema()
      .optional()
      .meta({
        description:
          "One of the signed-in learner's goals: its own course, whose lesson 1 is written for it, is left out",
      }),
    kind: z
      .enum(READY_LESSON_KINDS)
      .optional()
      .meta({ description: "Only the lessons of courses this kind of goal follows" }),
    language: learnerLanguageSchema.meta({ description: "The learner's language" }),
    query: z
      .string()
      .trim()
      .min(1)
      .max(MAX_READY_QUERY_LENGTH)
      .optional()
      .meta({ description: "Words in the course's or the lesson's title" }),
  })
  .meta({ id: "ReadyLessonsQuery" });

export type ReadyLessonsQuery = z.infer<typeof readyLessonsQuerySchema>;

export const readyLessonsResponseSchema = z
  .object({
    lessons: z
      .array(readyLessonSchema)
      .meta({
        description:
          "First lessons that are written and can start at once. Without `query`, the first page opens with the courses most goals followed lately. A page can hold fewer lessons than the next one, but never none while `nextCursor` reads more",
      }),
    nextCursor: z
      .string()
      .nullable()
      .meta({ description: "Reads the next page; null on the last one" }),
  })
  .meta({ id: "ReadyLessons" });

export type ReadyLessonsPage = z.infer<typeof readyLessonsResponseSchema>;
