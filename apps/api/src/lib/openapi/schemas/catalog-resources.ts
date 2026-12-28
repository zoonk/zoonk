import { coursePlanExampleSchema } from "@zoonk/core/catalog/course-plan-example-contract";
import { examPageSchema } from "@zoonk/core/exams/page/exam-page-contract";
import { goalContentCountrySchema } from "@zoonk/core/goals/country-contract";
import { instrumentChoiceSchema } from "@zoonk/core/goals/instrument-choice-contract";
import { lessonMapSchema } from "@zoonk/core/library/lessons/lesson-map";
import { courseReleaseSchema } from "@zoonk/core/plans/plan-course-contract";
import { ContentAudience, CourseFormat, CourseLevel } from "@zoonk/db";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  LESSON_RICH_TEXT,
  catalogTryLessonSchema,
  firstQuestionSchema,
} from "./catalog-try-lesson";

const generationStatusSchema = z.enum(["completed", "failed", "pending", "running"]);

export const catalogSearchQuerySchema = z
  .object({
    language: z
      .string()
      .min(2)
      .meta({ description: "Catalog language code", examples: ["en"] }),
    query: z.string().trim().min(1).meta({ description: "Search query" }),
  })
  .meta({ id: "CatalogSearchQuery" });

export const chapterCourseContextQuerySchema = z
  .object({
    courseId: uuidSchema()
      .optional()
      .meta({
        description:
          "Course to read the chapter in, since a chapter can be placed in several courses. Defaults to the chapter's home course; a course that doesn't place the chapter is not found.",
      }),
  })
  .meta({ id: "ChapterCourseContextQuery" });

export const catalogLessonQuerySchema = z
  .object({
    courseId: uuidSchema().meta({
      description:
        "Course the lesson is read in; a lesson its outline doesn't hold, or a course that isn't published, is not found",
    }),
  })
  .meta({ id: "CatalogLessonQuery" });

export const organizationSummarySchema = z
  .object({
    id: uuidSchema().meta({ description: "Organization ID" }),
    logo: z.string().nullable().meta({ description: "Organization logo URL" }),
    name: z.string().meta({ description: "Organization name" }),
    slug: z.string().meta({ description: "Organization slug" }),
  })
  .meta({ id: "OrganizationSummary" });

const nullableOrganizationSummarySchema = organizationSummarySchema
  .nullable()
  .meta({
    description: "Null for a learner's private course, which has no organization or public page",
  });

const courseLandingPageSchema = z
  .object({
    audience: z.array(z.string()).meta({ description: "Who the course is for, one line each" }),
    outcomes: z
      .array(z.string())
      .meta({ description: "What the course makes someone able to do, first steps first" }),
    valueProposition: z.string().meta({ description: "The course's promise in one sentence" }),
  })
  .meta({ id: "CourseLandingPage" });

export const courseAudienceSchema = z
  .enum(ContentAudience)
  .nullable()
  .meta({ description: "The course's intended audience. Null means a general audience." });

export const courseResourceSchema = z
  .object({
    audience: courseAudienceSchema,
    categories: z
      .array(z.enum(COURSE_CATEGORIES))
      .meta({ description: "Oldest first: the first is the course's subject, its pages' color" }),
    contentCountry: goalContentCountrySchema.nullable(),
    description: z.string().nullable(),
    editions: z
      .array(z.object({ id: uuidSchema(), language: z.string(), title: z.string() }))
      .meta({
        description:
          "The course's published editions in every language, itself included; empty for a learner's private course",
      }),
    exam: examPageSchema
      .nullable()
      .meta({
        description:
          "What the page of an exam (`format` `exam`) shows, from its official notice. An exam has no chapters of its own: starting it makes the plan typing its name does. Null for every other course",
      }),
    examplePlan: coursePlanExampleSchema
      .nullable()
      .meta({ deprecated: true, description: "Always null: apps built from v2.13.0 read it." }),
    format: z.enum(CourseFormat),
    generationId: z
      .string()
      .nullable()
      .meta({ description: "Run writing the course outline, followed through generations" }),
    generationStatus: generationStatusSchema.meta({
      description: "Whether every chapter of the course outline is written",
    }),
    id: uuidSchema(),
    imageUrl: z.string().nullable(),
    instrument: instrumentChoiceSchema
      .nullable()
      .meta({
        description:
          "The instrument the course teaches to play; null for other courses. Its level question asks how much the learner plays already and takes `none`, `basic` (a little) or `intermediate` (whole songs), with no test",
      }),
    landingPage: courseLandingPageSchema
      .nullable()
      .meta({ description: "The course page's copy; null until the course's details are written" }),
    language: z.string(),
    languageFlag: z
      .string()
      .nullable()
      .meta({
        description:
          "A language course's flag: a country's two-letter code, or a region's (`es-ct`, `gb-wls`, `arab`), as flag-icons names them; null for other courses",
      }),
    levels: z
      .array(z.object({ level: z.enum(CourseLevel), written: z.boolean() }))
      .meta({
        description:
          "Every level the course covers, in order: a course on the path to mastery covers Beginner to Advanced, and `written` is false for a level whose chapters are still being written; empty until any chapter is written",
      }),
    listedAsId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The course the catalog lists in this one's place, such as a language's own course for an exam's course on it: starting this one starts that one. Null when it's listed as itself",
      }),
    organization: nullableOrganizationSummarySchema,
    quickTestMinutes: z
      .int()
      .positive()
      .meta({
        description:
          "About how long the level question's quick test (\"Not sure\") takes when starting this course: the level test of the language goal it starts, or another goal's placement",
      }),
    release: courseReleaseSchema
      .optional()
      .meta({ description: "The release taught by this product course, when known" }),
    slug: z.string(),
    supportsEditions: z
      .boolean()
      .optional()
      .meta({ description: "Whether this course can be started in another content language." }),
    targetLanguage: z.string().nullable(),
    title: z.string(),
    tryLesson: catalogTryLessonSchema
      .nullable()
      .meta({ description: "Null when none of the course's first lessons opens with a question" }),
  })
  .meta({ id: "CourseResource" });

const chapterFieldsSchema = z.object({
  courseId: uuidSchema().meta({ description: "Course the chapter is read in" }),
  description: z.string(),
  generationId: z
    .string()
    .nullable()
    .meta({ description: "Run writing the chapter's lesson outline" }),
  generationStatus: generationStatusSchema.meta({
    description: "Whether the chapter's lesson titles and descriptions are written",
  }),
  id: uuidSchema(),
  language: z.string(),
  level: z.enum(CourseLevel).meta({ description: "Level band the course places the chapter in" }),
  objectives: z.array(z.string()).meta({ description: "What the chapter teaches, one line each" }),
  position: z
    .number()
    .int()
    .min(0)
    .meta({ description: "0-based position across the whole course outline" }),
  slug: z.string(),
  title: z.string(),
});

export const chapterResourceSchema = chapterFieldsSchema
  .extend({
    tryLesson: catalogTryLessonSchema
      .nullable()
      .meta({ description: "Null when none of the chapter's first lessons opens with a question" }),
  })
  .meta({ id: "ChapterResource" });

const courseChapterSchema = chapterFieldsSchema
  .extend({
    lessonCount: z.int().min(0),
    lessons: z
      .array(
        z.object({
          estimatedMinutes: z.int().nonnegative(),
          id: uuidSchema(),
          slug: z.string(),
          title: z.string(),
        }),
      )
      .meta({
        description: "The chapter's visible lessons in order, as its course's outline lists them",
      }),
  })
  .meta({ id: "CourseChapter" });

const lessonResourceSchema = z
  .object({
    chapterId: uuidSchema(),
    courseId: uuidSchema(),
    description: z.string().nullable(),
    estimatedMinutes: z.int().nonnegative().meta({ description: "How long the lesson takes" }),
    generationId: z.string().nullable().meta({ description: "Run writing the lesson's content" }),
    generationStatus: generationStatusSchema.meta({
      description: "Whether the lesson's content is written",
    }),
    id: uuidSchema(),
    language: z.string(),
    position: z.int().min(0).meta({ description: "0-based position in the chapter" }),
    slug: z.string(),
    title: z.string().nullable(),
  })
  .meta({ id: "LessonResource" });

export const catalogSearchResponseSchema = z
  .object({
    brands: z
      .array(z.object({ id: uuidSchema(), name: z.string(), slug: z.string() }))
      .meta({ description: "Brands whose name matches, for GET /brands/{brandSlug}" }),
    chapters: z.array(
      z.object({
        courseId: uuidSchema(),
        courseSlug: z.string(),
        courseTitle: z.string(),
        description: z.string(),
        id: uuidSchema(),
        language: z.string(),
        organizationSlug: z.string(),
        slug: z.string(),
        title: z.string(),
      }),
    ),
    courses: z.array(
      z.object({
        description: z.string().nullable(),
        id: uuidSchema(),
        imageUrl: z.string().nullable(),
        language: z.string(),
        organizationSlug: z.string(),
        slug: z.string(),
        targetLanguage: z
          .string()
          .nullable()
          .meta({ description: "The language a language course teaches; null for other courses" }),
        title: z.string(),
      }),
    ),
    products: z
      .array(
        z.object({
          brandName: z.string(),
          brandSlug: z.string(),
          id: uuidSchema(),
          name: z.string(),
          slug: z.string(),
        }),
      )
      .meta({
        description:
          "What those brands and others make, by its own name, for GET /brands/{brandSlug}/products/{productSlug}",
      }),
  })
  .meta({ id: "CatalogSearchResponse" });

export const courseChapterListResponseSchema = z
  .object({ data: z.array(courseChapterSchema) })
  .meta({ id: "CourseChapterListResponse" });

export const chapterLessonListResponseSchema = z
  .object({ data: z.array(lessonResourceSchema) })
  .meta({ id: "ChapterLessonListResponse" });

export const catalogLessonSchema = z
  .object({
    description: z.string(),
    firstScreen: z
      .discriminatedUnion("kind", [
        firstQuestionSchema,
        z
          .object({
            kind: z.literal("text"),
            text: z.string().meta({ description: LESSON_RICH_TEXT }),
          })
          .meta({ id: "CatalogFirstText" }),
        z
          .object({ kind: z.literal("start") })
          .meta({
            description: "A first screen with nothing to show before the lesson",
            id: "CatalogFirstStart",
          }),
      ])
      .nullable()
      .meta({ description: "What the lesson opens with; null until its content is written" }),
    id: uuidSchema(),
    language: z.string(),
    summary: lessonMapSchema
      .nullable()
      .meta({
        description: `What the lesson teaches; null until it's written. Each idea's \`text\` is ${LESSON_RICH_TEXT}`,
      }),
    title: z.string(),
  })
  .meta({ id: "CatalogLesson" });
