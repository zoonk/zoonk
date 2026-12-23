import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { chaptersOwnedBy, lessonsOwnedBy } from "../../../library/_utils/content-organization";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";
import {
  SCREEN_PARTS_INCLUDE,
  lessonPracticeFields,
  readLessonPractice,
  screenPartsFields,
  toScreenParts,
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

const NOT_FOUND = { message: "Nothing of yours has that id.", status: "notFound" } as const;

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

    const found = await prisma.course.findMany({
      include: {
        _count: { select: { courseChapters: true, goals: { where: { organizationId } } } },
      },
      orderBy: { id: "desc" },
      where: { ...companyCourses(actor), archivedAt: archived ? { not: null } : null },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        courses: rows.map((course) => ({
          ...toCourse(course),
          chapters: course._count.courseChapters,
          started: course.visibility === "private" ? null : course._count.goals,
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

    const course = await prisma.course.findFirst({
      include: {
        courseChapters: {
          include: {
            chapter: {
              include: {
                lessons: {
                  include: { lesson: true },
                  orderBy: { position: "asc" },
                  where: { lesson: contentSeenBy(actor) },
                },
              },
            },
          },
          orderBy: [{ level: "asc" }, { position: "asc" }],
          where: {
            chapter: { ...chaptersOwnedBy(organizationId), ownerId: null, ...contentSeenBy(actor) },
          },
        },
      },
      where: { ...companyCourses(actor), id: courseId },
    });

    return course
      ? {
          data: {
            ...toCourse(course),
            chapters: course.courseChapters.map(({ chapter }) => ({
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
    const lesson = await prisma.lesson.findFirst({
      include: {
        steps: {
          include: SCREEN_PARTS_INCLUDE,
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
        },
      },
      where: {
        ...lessonsOwnedBy(actor.organizationId),
        id: lessonId,
        ownerId: null,
        ...contentSeenBy(actor),
      },
    });

    return lesson
      ? {
          data: {
            ...(await readLessonPractice({ lessonId, organizationId: actor.organizationId })),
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
