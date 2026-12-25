import "server-only";
import {
  type MindMapStructure,
  mindMapStructureSchema,
} from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type CourseLevel, type GenerationStatus, asc, db, matching, sql, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyReader } from "../../companies/get-company-reader";
import { type BrandRefusal } from "../_utils/brand-actor";
import { academyPlanSchema } from "../academy/academy-plan";

type OutlineLesson = {
  /** What people read about it before they start. */
  description: string;
  /** A change someone proposed to it waits for an admin. */
  hasWaiting: boolean;
  id: string;
  /** Its screens are written. Until then the first person who reaches it starts them. */
  isWritten: boolean;
  title: string;
};

type OutlineChapter = {
  /** Its place's area and level, which moving chapters keeps. */
  area: string | null;
  description: string;
  id: string;
  lessons: OutlineLesson[];
  level: CourseLevel;
  /** The map people can open after the chapter, once someone asked for it. */
  map: { hasPicture: boolean; id: string; structure: MindMapStructure } | null;
  title: string;
};

export type BrandCourseDetail = {
  chapters: OutlineChapter[];
  description: string;
  id: string;
  /** What customers see of it on the company's page. Null for a course that was never there. */
  onPage: {
    imageUrl: string | null;
    isHidden: boolean;
    /** The lessons it promises there. */
    lessons: string[];
    line: string;
    /** What hiding and showing it name: the course in the page's main language. */
    placeId: string;
    /** The same course in each language of the page, the main one first. */
    versions: { id: string; language: string }[];
  } | null;
  /**
   * Whether its lessons are named; `failed` can be asked for again when a problem asked for it.
   * `promised`: its page names them, and they're written once someone starts it.
   */
  outline: "failed" | "promised" | "ready" | "writing";
  /** The problem it answers. */
  problemId: string | null;
  teamOnly: boolean;
  title: string;
};

function toOutline(
  status: GenerationStatus | null,
  { isBeingWritten, isPromised }: { isBeingWritten: boolean; isPromised: boolean },
): BrandCourseDetail["outline"] {
  if (status === null || status === "completed") {
    return "ready";
  }

  // One that failed is promised still: the next person to start it has it written.
  if (isPromised) {
    return isBeingWritten ? "writing" : "promised";
  }

  return status === "failed" ? "failed" : "writing";
}

/** Where the course stands on the page, which a translation takes from the one it translates. */
async function readOnPage(courseId: string): Promise<BrandCourseDetail["onPage"]> {
  const row = await db.query.academyCourses.findFirst({ where: { courseId } });

  if (!row) {
    return null;
  }

  const placeId = row.originalId ?? row.courseId;

  const versions = await db.query.academyCourses.findMany({
    orderBy: (place) => [sql`${place.originalId} asc nulls first`, asc(place.language)],
    where: {
      OR: [{ courseId: placeId }, { originalId: placeId }],
      course: { archivedAt: { isNull: true } },
    },
    with: { course: { columns: { imageUrl: true } } },
  });

  const original = versions.find((version) => version.courseId === placeId);

  return {
    imageUrl: original?.course.imageUrl ?? null,
    isHidden: Boolean(original?.hiddenAt),
    lessons: academyPlanSchema.parse(row.plan).map(({ title }) => title),
    line: row.line,
    placeId,
    versions: versions.map(({ courseId: id, language }) => ({ id, language })),
  };
}

type MapRow = { id: string; imageUrl: string | null; status: GenerationStatus; structure: unknown };

function toMap(row: MapRow | null): OutlineChapter["map"] {
  const structure = mindMapStructureSchema.safeParse(row?.structure);

  return row?.status === "completed" && structure.success
    ? { hasPicture: row.imageUrl !== null, id: row.id, structure: structure.data }
    : null;
}

/** One of the company's courses, whole, for its team to put in order. */
export async function getBrandCourse({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { course: BrandCourseDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const editor = await getCompanyReader(organizationId);

  if (editor.status !== "ready") {
    return editor;
  }

  const course = isUuid(courseId)
    ? await db.query.courses.findFirst({
        where: {
          archivedAt: { isNull: true },
          id: courseId,
          organizationId: editor.organizationId,
          userId: { isNull: true },
        },
        with: {
          brandProblems: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } },
          courseChapters: {
            orderBy: (row) => [asc(row.level), asc(row.position)],
            with: {
              chapter: {
                with: {
                  lessons: {
                    orderBy: { position: "asc" },
                    with: {
                      lesson: {
                        columns: { contentStatus: true, description: true, id: true, title: true },
                      },
                    },
                  },
                  mindMap: { columns: { id: true, imageUrl: true, status: true, structure: true } },
                },
              },
            },
          },
        },
      })
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  const lessonIds = course.courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => lesson.id),
  );

  const [onPage, proposed] = await Promise.all([
    readOnPage(course.id),
    db
      .selectDistinct({ unitId: tables.contentFixes.unitId })
      .from(tables.contentFixes)
      .where(
        matching.contentFixes({
          organizationId: editor.organizationId,
          status: "proposed",
          unitId: { in: [...lessonIds] },
        }),
      ),
  ]);

  const waiting = new Set(proposed.map((fix) => fix.unitId));

  return {
    course: {
      chapters: course.courseChapters.map(({ area, chapter, level }) => ({
        area,
        description: chapter.description,
        id: chapter.id,
        lessons: chapter.lessons.map(({ lesson }) => ({
          description: lesson.description,
          hasWaiting: waiting.has(lesson.id),
          id: lesson.id,
          isWritten: lesson.contentStatus === "completed",
          title: lesson.title,
        })),
        level,
        map: toMap(chapter.mindMap),
        title: chapter.title,
      })),
      description: course.description ?? "",
      id: course.id,
      onPage,
      outline: toOutline(course.outlineStatus, {
        isBeingWritten: course.courseChapters.some(
          ({ chapter }) =>
            chapter.outlineStatus === "pending" || chapter.outlineStatus === "running",
        ),
        isPromised: onPage !== null,
      }),
      problemId: course.brandProblems[0]?.id ?? null,
      teamOnly: course.visibility === "private",
      title: course.title,
    },
    status: "ready",
    subscribed: editor.subscribed,
  };
}
