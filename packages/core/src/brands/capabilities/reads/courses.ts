import "server-only";
import { type Filter, and, asc, db, eq, tables } from "@zoonk/db";
import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { toCourseLine } from "../../lessons/_utils/course-line";
import { NOT_FOUND } from "../_utils/not-found";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const audienceSchema = z
  .enum(["public", "team"])
  .meta({ description: "team: only the company's own members open it" });

const courseFields = {
  archived: z.boolean(),
  audience: audienceSchema,
  description: z.string().nullable(),
  id: uuidSchema(),
  kind: z
    .enum(AcademyCourseKind)
    .nullable()
    .meta({
      description:
        "A lesson on the page: why it's worth it, or howTo for one task. null for a course that isn't on it",
    }),
  language: z.string(),
  line: z
    .string()
    .nullable()
    .meta({ description: "On the page: what someone has by the end of it, or null for none" }),
  needs: z
    .string()
    .nullable()
    .meta({ description: "On the page: what people need before it, or null for nothing" }),
  onPage: z
    .boolean()
    .meta({
      description:
        "Published on the page, hidden or not. false for a team's, and for one that waits for AcademyCourse.publish, which nobody finds",
    }),
  originalId: uuidSchema()
    .nullable()
    .meta({ description: "The course this one says in another language" }),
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

const WITH_KIND = {
  academyCourse: {
    columns: { kind: true, needs: true, originalId: true, position: true },
    with: { original: { columns: { kind: true } } },
  },
} as const;

type Kind = AcademyCourseKind | null;

function toCourse(course: {
  academyCourse: {
    kind: Kind;
    needs: string | null;
    original: { kind: Kind } | null;
    originalId: string | null;
    position: number | null;
  } | null;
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
    kind: course.academyCourse?.kind ?? course.academyCourse?.original?.kind ?? null,
    language: course.language,
    line: course.academyCourse ? toCourseLine(course) : null,
    needs: course.academyCourse?.needs ?? null,
    onPage: (course.academyCourse?.position ?? null) !== null,
    originalId: course.academyCourse?.originalId ?? null,
    productId: course.productId,
    title: course.title,
  };
}

export const listCourses = defineCapability({
  command: "courses",
  description:
    "The company's lessons and courses on its page or being made for it, each one a course here, and the courses its team opens, newest first. get_course gives the ids of what's in one.",
  effect: "read",
  input: z.strictObject({
    archived: z.boolean().default(false).meta({ description: "true: the archived ones" }),
    page: pageSchema,
  }),
  name: "list_courses",
  open: true,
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
      with: { ...WITH_KIND, courseChapters: { columns: { chapterId: true } } },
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
  summary: "Every course and lesson you have, your team's too",
  teamsDescription:
    "The company's courses, newest first, with how many people started each. Read one with get_course before changing it.",
  teamsSummary: "Your courses, and how many people started each",
  title: "Lessons and courses",
});

const outlinedLesson = z.object({
  canDo: z.string().nullable(),
  description: z.string(),
  id: uuidSchema(),
  originalId: uuidSchema()
    .nullable()
    .meta({ description: "In another language's course: the lesson this one says again" }),
  title: z.string(),
  written: z
    .boolean()
    .meta({
      description:
        "false: send its screens with Lesson.setScreens. Nobody sees one of the page until then; in a team's course, Zoonk's AI writes them when the first person opens it",
    }),
});

const chapterSchema = z.object({
  description: z.string(),
  id: uuidSchema(),
  lessons: z.array(outlinedLesson),
  originalId: uuidSchema().nullable(),
  title: z.string(),
});

export const getCourse = defineCapability({
  command: "course",
  description: "One course's chapters and lessons, in order, with their ids.",
  effect: "read",
  input: z.strictObject({ courseId: uuidSchema() }),
  name: "get_course",
  open: true,
  output: z.object({ ...courseFields, chapters: z.array(chapterSchema) }),
  path: "/courses/{courseId}",
  products: ["brands", "teams"],
  role: "member",
  run: async (actor, { courseId }) => {
    const { organizationId } = actor;

    const course = await db.query.courses.findFirst({
      where: { ...companyCourses(actor), id: courseId },
      with: {
        ...WITH_KIND,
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
                originalId: lesson.originalId,
                title: lesson.title,
                written: lesson.contentStatus === "completed",
              })),
              originalId: chapter.originalId,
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
