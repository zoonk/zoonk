import "server-only";
import {
  type MindMapStructure,
  mindMapStructureSchema,
} from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type CourseLevel, type GenerationStatus, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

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
  /** Whether its lessons are named; `failed` can be asked for again when a problem asked for it. */
  outline: "failed" | "ready" | "writing";
  /** The problem it answers. */
  problemId: string | null;
  teamOnly: boolean;
  title: string;
};

function toOutline(status: GenerationStatus | null): BrandCourseDetail["outline"] {
  if (status === null || status === "completed") {
    return "ready";
  }

  return status === "failed" ? "failed" : "writing";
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

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const course = isUuid(courseId)
    ? await prisma.orm.public.Course.where({
        archivedAt: null,
        id: courseId,
        organizationId: reader.organizationId,
        userId: null,
      })
        .include("brandProblems", (brandProblems) => brandProblems.limit(1).select("id"))
        .include("courseChapters", (courseChapters) =>
          courseChapters
            .orderBy([
              (courseChapter) => courseChapter.level.asc(),
              (courseChapter) => courseChapter.position.asc(),
            ])
            .include("chapter", (chapterRows) =>
              chapterRows
                .include("lessons", (lessonsRows) =>
                  lessonsRows
                    .orderBy((lessonsRow) => lessonsRow.position.asc())
                    .include("lesson", (lessonRows) =>
                      lessonRows.select("contentStatus", "description", "id", "title"),
                    ),
                )
                .include("mindMap", (mindMap) =>
                  mindMap.select("id", "imageUrl", "status", "structure"),
                ),
            ),
        )
        .first()
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  const chapters = course.courseChapters.map(({ area, chapter, level }) => {
    const { lessons, ...placed } = related(chapter);
    return { ...placed, area, lessons: lessons.map(({ lesson }) => related(lesson)), level };
  });

  const lessonIds = chapters.flatMap(({ lessons }) => lessons.map(({ id }) => id));

  const proposed = await prisma.orm.public.ContentFix.where({
    organizationId: reader.organizationId,
    status: "proposed",
  })
    .where((fix) => fix.unitId.in(lessonIds))
    .select("unitId")
    .distinct("unitId")
    .all();

  const waiting = new Set(proposed.map((fix) => fix.unitId));

  return {
    course: {
      chapters: chapters.map((chapter) => ({
        area: chapter.area,
        description: chapter.description,
        id: chapter.id,
        lessons: chapter.lessons.map((lesson) => ({
          description: lesson.description,
          hasWaiting: waiting.has(lesson.id),
          id: lesson.id,
          isWritten: lesson.contentStatus === "completed",
          title: lesson.title,
        })),
        level: chapter.level,
        map: toMap(chapter.mindMap),
        title: chapter.title,
      })),
      description: course.description ?? "",
      id: course.id,
      outline: toOutline(course.outlineStatus),
      problemId: course.brandProblems[0]?.id ?? null,
      teamOnly: course.visibility === "private",
      title: course.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
