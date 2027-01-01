import "server-only";
import { type Filter, and, asc, db, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { listBookWords } from "../../../library/drawings/drawing-words";
import { type DrawnLine } from "../../../library/drawings/drawn-lines";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { readDrawnDetail } from "../../courses/_utils/drawn-detail";
import { NOT_FOUND } from "../_utils/not-found";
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
  return {
    organizationId: actor.organizationId,
    userId: { isNull: true },
    ...contentSeenBy(actor),
  } satisfies Filter<"courses">;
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
  products: ["brands", "teams"],
  role: "member",
  run: async (actor, { archived, page }) => {
    const { organizationId } = actor;

    const found = await db.query.courses.findMany({
      extras: {
        started: (row) =>
          db.$count(
            tables.goals,
            and(
              eq(tables.goals.primaryCourseId, row.id),
              eq(tables.goals.organizationId, organizationId),
            ),
          ),
      },
      orderBy: { id: "desc" },
      where: {
        ...companyCourses(actor),
        archivedAt: archived ? { isNotNull: true } : { isNull: true },
      },
      with: { courseChapters: { columns: { chapterId: true } } },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        courses: rows.map((course) => ({
          ...toCourse(course),
          chapters: course.courseChapters.length,
          started: course.visibility === "private" ? null : course.started,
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
  products: ["brands", "teams"],
  role: "member",
  run: async (actor, { courseId }) => {
    const { organizationId } = actor;

    const course = await db.query.courses.findFirst({
      where: { ...companyCourses(actor), id: courseId },
      with: {
        courseChapters: {
          orderBy: (row) => [asc(row.level), asc(row.position)],
          where: {
            chapter: { organizationId, ownerId: { isNull: true }, ...contentSeenBy(actor) },
          },
          with: {
            chapter: {
              with: {
                lessons: {
                  orderBy: { position: "asc" },
                  where: { lesson: contentSeenBy(actor) },
                  with: { lesson: true },
                },
              },
            },
          },
        },
      },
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

const lineSchema = z.object({
  at: z.string().meta({ description: "Where it is, as a change of its words names it" }),
  text: z.string(),
});

const drawnSchema = z
  .object({
    map: z.array(lineSchema).meta({ description: "What it says at the end, all it taught" }),
    onPicture: z.array(z.string()).meta({ description: "The words written on its drawing" }),
    screens: z.array(
      z.object({
        drop: z
          .string()
          .optional()
          .meta({ description: "Names this screen when it's to go. Missing: it has to stay" }),
        lines: z.array(lineSchema),
      }),
    ),
  })
  .meta({
    description:
      "For a lesson taught on one drawing: every line it says, screen by screen. null for a lesson made of separate screens",
  });

function toDrawnText(
  detail: Awaited<ReturnType<typeof readDrawnDetail>>,
): z.input<typeof drawnSchema> | null {
  const toLines = (lines: readonly DrawnLine[]) => lines.map(({ at, text }) => ({ at, text }));

  return (
    detail && {
      map: toLines(detail.map),
      onPicture: listBookWords(detail.drawing),
      screens: detail.screens.map(({ drop, lines }) => ({ drop, lines: toLines(lines) })),
    }
  );
}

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
    drawn: drawnSchema.nullable(),
    title: z.string(),
    version: z
      .int()
      .meta({ description: "What Lesson.setScreens takes as version. 0: nobody wrote it yet" }),
    written: z.boolean(),
  }),
  path: "/lessons/{lessonId}",
  products: ["brands", "teams"],
  role: "member",
  run: async (actor, { lessonId }) => {
    const lesson = await db.query.lessons.findFirst({
      where: {
        id: lessonId,
        organizationId: actor.organizationId,
        ownerId: { isNull: true },
        ...contentSeenBy(actor),
      },
      with: {
        steps: { ...SCREEN_PARTS_INCLUDE, orderBy: { position: "asc" }, where: CURRENT_STEPS },
      },
    });

    return lesson
      ? {
          data: {
            ...(await readLessonPractice(actor, lessonId)),
            canDo: lesson.canDo,
            description: lesson.description,
            drawn: toDrawnText(await readDrawnDetail(lesson.steps)),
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
