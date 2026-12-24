import "server-only";
import { prisma, related } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { NOT_FOUND } from "../_utils/not-found";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";
import {
  lessonPracticeFields,
  readLessonPractice,
  screenPartsFields,
  toScreenParts,
  withScreenParts,
} from "./lesson-parts";

const audienceSchema = z
  .enum(["public", "team"])
  .meta({ description: "team: only the company's own members open it" });

const courseFields = {
  archived: z.boolean(),
  audience: audienceSchema,
  description: z.string().nullable(),
  id: uuidSchema(),
  language: z.string(),
  productId: uuidSchema().nullable(),
  title: z.string(),
};

/** A plan written for one customer's own case is a course too, and is theirs: never listed or read here. */
function companyCourses(actor: BrandActor) {
  return { organizationId: actor.organizationId, userId: null, ...contentSeenBy(actor) };
}

function toCourse(course: {
  archivedAt: Date | null;
  description: string | null;
  id: string;
  language: string;
  productId: string | null;
  title: string;
  visibility: "private" | "public";
}) {
  return {
    archived: course.archivedAt !== null,
    audience: course.visibility === "private" ? ("team" as const) : ("public" as const),
    description: course.description,
    id: course.id,
    language: course.language,
    productId: course.productId,
    title: course.title,
  };
}

export const listCourses = defineCapability({
  command: "courses",
  description:
    "The company's courses, newest first, with how many people started each. Read one with get_course before changing it.",
  effect: "read",
  input: z.strictObject({
    archived: z.boolean().default(false).meta({ description: "true: the archived ones" }),
    page: pageSchema,
  }),
  name: "list_courses",
  output: z.object({
    courses: z.array(
      z.object({
        ...courseFields,
        chapters: z.int(),
        started: z
          .int()
          .nullable()
          .meta({
            description: "null for a team-only course, where a number could give away who started",
          }),
      }),
    ),
    nextPage: nextPageSchema,
  }),
  path: "/courses",
  role: "member",
  run: async (actor, { archived, page }) => {
    const { organizationId } = actor;

    const { skip, take } = readPage(page);

    const found = await prisma.orm.public.Course.where(companyCourses(actor))
      .where((course) => (archived ? course.archivedAt.isNotNull() : course.archivedAt.isNull()))
      .include("courseChapters", (chapters) => chapters.count())
      .include("goals", (goals) => goals.where({ organizationId }).count())
      .orderBy((course) => course.id.desc())
      .offset(skip)
      .limit(take)
      .all();

    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        courses: rows.map((course) => ({
          ...toCourse(course),
          chapters: course.courseChapters,
          started: course.visibility === "private" ? null : course.goals,
        })),
        nextPage,
      },
      status: "ok",
    };
  },
  summary: "Your courses, and how many people started each",
  title: "Courses",
});

const outlinedLesson = z.object({
  canDo: z.string().nullable(),
  description: z.string(),
  id: uuidSchema(),
  title: z.string(),
  written: z
    .boolean()
    .meta({
      description:
        "false: send its screens with Lesson.setScreens, or Zoonk's AI writes them when the first person opens it",
    }),
});

const chapterSchema = z.object({
  description: z.string(),
  id: uuidSchema(),
  lessons: z.array(outlinedLesson),
  title: z.string(),
});

export const getCourse = defineCapability({
  command: "course",
  description: "One course's chapters and lessons, in order, with their ids.",
  effect: "read",
  input: z.strictObject({ courseId: uuidSchema() }),
  name: "get_course",
  output: z.object({ ...courseFields, chapters: z.array(chapterSchema) }),
  path: "/courses/{courseId}",
  role: "member",
  run: async (actor, { courseId }) => {
    const { organizationId } = actor;

    const course = await prisma.orm.public.Course.where({ ...companyCourses(actor), id: courseId })
      .include("courseChapters", (places) =>
        places
          .where((place) =>
            place.chapter.some({ organizationId, ownerId: null, ...contentSeenBy(actor) }),
          )
          .orderBy([(place) => place.level.asc(), (place) => place.position.asc()])
          .include("chapter", (chapter) =>
            chapter.include("lessons", (taught) =>
              taught
                .where((place) => place.lesson.some(contentSeenBy(actor)))
                .orderBy((place) => place.position.asc())
                .include("lesson"),
            ),
          ),
      )
      .first();

    return course
      ? {
          data: {
            ...toCourse(course),
            chapters: course.courseChapters
              .map((place) => related(place.chapter))
              .map((chapter) => ({
                description: chapter.description,
                id: chapter.id,
                lessons: chapter.lessons.map(({ lesson }) => ({
                  canDo: lesson.canDo,
                  description: lesson.description,
                  id: lesson.id,
                  title: lesson.title,
                  written: lesson.contentStatus === "completed",
                })),
                title: chapter.title,
              })),
          },
          status: "ok",
        }
      : NOT_FOUND;
  },
  summary: "One course's chapters and lessons",
  title: "Course",
});

export const getLesson = defineCapability({
  command: "lesson",
  description:
    "Everything in one lesson, as it is now: its screens, what's behind them, and the questions asked later. Each has the id a change names. Read it before proposing a change, since a change sends whole fields.",
  effect: "read",
  input: z.strictObject({ lessonId: uuidSchema() }),
  name: "get_lesson",
  output: z.object({
    canDo: z.string().nullable(),
    description: z.string(),
    id: uuidSchema(),
    ideas: z
      .array(
        z.object({
          about: z
            .string()
            .nullable()
            .meta({ description: "What people read about it before they start" }),
          label: z.string().nullable(),
          text: z.string(),
        }),
      )
      .meta({ description: "What it teaches, in the order screens name them" }),
    language: z.string(),
    screens: z.array(
      z.object({
        content: z.json().meta({ description: "Its fields, by the kind of screen" }),
        ...screenPartsFields,
        id: uuidSchema().meta({ description: "The Step id" }),
        kind: z.string(),
        pictureId: uuidSchema().nullable(),
        questionId: uuidSchema()
          .nullable()
          .meta({ description: "The practice question (Item) id" }),
      }),
    ),
    ...lessonPracticeFields,
    title: z.string(),
    version: z
      .int()
      .meta({ description: "What Lesson.setScreens takes as version. 0: nobody wrote it yet" }),
    written: z.boolean(),
  }),
  path: "/lessons/{lessonId}",
  role: "member",
  run: async (actor, { lessonId }) => {
    const lesson = await prisma.orm.public.Lesson.where({
      id: lessonId,
      organizationId: actor.organizationId,
      ownerId: null,
      ...contentSeenBy(actor),
    })
      .include("steps", (steps) =>
        steps
          .where(CURRENT_STEPS)
          .with(withScreenParts)
          .orderBy((step) => step.position.asc()),
      )
      .first();

    return lesson
      ? {
          data: {
            ...(await readLessonPractice(actor, lessonId)),
            canDo: lesson.canDo,
            description: lesson.description,
            id: lesson.id,
            ideas: (readSavedLessonMap(lesson.summary)?.ideas ?? []).map(
              ({ about, label, text }) => ({ about: about ?? null, label: label ?? null, text }),
            ),
            language: lesson.language,
            screens: lesson.steps.map((step) => ({
              ...toScreenParts(step),
              content: z.json().parse(step.content),
              id: step.id,
              kind: step.kind,
              pictureId: step.mediaAssetId,
              questionId: step.itemId,
            })),
            title: lesson.title,
            version: lesson.steps[0]?.version ?? 0,
            written: lesson.contentStatus === "completed",
          },
          status: "ok",
        }
      : NOT_FOUND;
  },
  summary: "One lesson's screens",
  title: "Lesson",
});
