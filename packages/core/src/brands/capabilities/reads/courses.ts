import "server-only";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { chaptersOwnedBy, lessonsOwnedBy } from "../../../library/_utils/content-organization";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { afterSchema, nextSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const audienceSchema = z
  .enum(["public", "team"])
  .meta({ description: "team: only the company's own members open it" });

const courseFields = {
  archived: z.boolean(),
  audience: audienceSchema,
  description: z.string().nullable(),
  id: z.uuid(),
  language: z.string(),
  productId: z.uuid().nullable(),
  title: z.string(),
};

/** A plan written for one customer's own case is a course too, and is theirs: never listed or read here. */
function companyCourses(organizationId: string) {
  return { organizationId, userId: null };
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
    after: afterSchema,
    archived: z.boolean().default(false).meta({ description: "true: the archived ones" }),
  }),
  name: "list_courses",
  output: z.object({
    courses: z.array(z.object({ ...courseFields, chapters: z.int(), started: z.int() })),
    next: nextSchema,
  }),
  path: "/courses",
  role: "member",
  run: async ({ organizationId }, { after, archived }) => {
    const found = await prisma.course.findMany({
      include: {
        _count: { select: { courseChapters: true, goals: { where: { organizationId } } } },
      },
      orderBy: { id: "desc" },
      where: { ...companyCourses(organizationId), archivedAt: archived ? { not: null } : null },
      ...readPage(after),
    });

    const { next, rows } = toPage(found, after);

    return {
      data: {
        courses: rows.map((course) => ({
          ...toCourse(course),
          chapters: course._count.courseChapters,
          started: course._count.goals,
        })),
        next,
      },
      status: "ok",
    };
  },
  title: "Courses",
});

export const getCourse = defineCapability({
  command: "course",
  description: "One course's chapters and lessons, in order, with their ids.",
  effect: "read",
  input: z.strictObject({ courseId: z.uuid() }),
  name: "get_course",
  output: z.object({
    ...courseFields,
    chapters: z.array(
      z.object({
        description: z.string(),
        id: z.uuid(),
        lessons: z.array(
          z.object({
            canDo: z.string().nullable(),
            description: z.string(),
            id: z.uuid(),
            title: z.string(),
            written: z
              .boolean()
              .meta({
                description: "false: its screens are written when the first person opens it",
              }),
          }),
        ),
        title: z.string(),
      }),
    ),
  }),
  path: "/courses/{courseId}",
  role: "member",
  run: async ({ organizationId }, { courseId }) => {
    const course = await prisma.course.findFirst({
      include: {
        courseChapters: {
          include: {
            chapter: {
              include: { lessons: { include: { lesson: true }, orderBy: { position: "asc" } } },
            },
          },
          orderBy: [{ level: "asc" }, { position: "asc" }],
          where: { chapter: { ...chaptersOwnedBy(organizationId), ownerId: null } },
        },
      },
      where: { ...companyCourses(organizationId), id: courseId },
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
  title: "Course",
});

export const getLesson = defineCapability({
  command: "lesson",
  description:
    "One lesson and its screens, as they are now. Read it before proposing a change to a screen, since a change sends whole fields.",
  effect: "read",
  input: z.strictObject({ lessonId: z.uuid() }),
  name: "get_lesson",
  output: z.object({
    canDo: z.string().nullable(),
    description: z.string(),
    id: z.uuid(),
    language: z.string(),
    screens: z.array(
      z.object({
        content: z.json().meta({ description: "Its fields, by the kind of screen" }),
        explanations: z
          .array(z.object({ explanation: z.string(), id: z.uuid() }))
          .meta({ description: "What people read after a wrong answer (AnswerExplanation ids)" }),
        id: z.uuid().meta({ description: "The Step id" }),
        kind: z.string(),
        pictureId: z.uuid().nullable(),
        questionId: z.uuid().nullable().meta({ description: "The practice question (Item) id" }),
      }),
    ),
    title: z.string(),
    written: z.boolean(),
  }),
  path: "/lessons/{lessonId}",
  role: "member",
  run: async ({ organizationId }, { lessonId }) => {
    const lesson = await prisma.lesson.findFirst({
      include: {
        steps: {
          include: {
            answerExplanations: { orderBy: { id: "asc" }, select: { explanation: true, id: true } },
          },
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
        },
      },
      where: { ...lessonsOwnedBy(organizationId), id: lessonId, ownerId: null },
    });

    return lesson
      ? {
          data: {
            canDo: lesson.canDo,
            description: lesson.description,
            id: lesson.id,
            language: lesson.language,
            screens: lesson.steps.map((step) => ({
              content: z.json().parse(step.content),
              explanations: step.answerExplanations,
              id: step.id,
              kind: step.kind,
              pictureId: step.mediaAssetId,
              questionId: step.itemId,
            })),
            title: lesson.title,
            written: lesson.contentStatus === "completed",
          },
          status: "ok",
        }
      : NOT_FOUND;
  },
  title: "Lesson",
});
