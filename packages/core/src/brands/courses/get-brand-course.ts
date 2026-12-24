import "server-only";
import {
  type MindMapStructure,
  mindMapStructureSchema,
} from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type CourseLevel, type GenerationStatus, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "../_utils/brand-actor";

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

  const editor = await getCompanyEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const course = isUuid(courseId)
    ? await prisma.course.findFirst({
        include: {
          brandProblems: { select: { id: true }, take: 1 },
          courseChapters: {
            include: {
              chapter: {
                include: {
                  lessons: {
                    include: {
                      lesson: {
                        select: { contentStatus: true, description: true, id: true, title: true },
                      },
                    },
                    orderBy: { position: "asc" },
                  },
                  mindMap: { select: { id: true, imageUrl: true, status: true, structure: true } },
                },
              },
            },
            orderBy: [{ level: "asc" }, { position: "asc" }],
          },
        },
        where: {
          archivedAt: null,
          id: courseId,
          organizationId: editor.organizationId,
          userId: null,
        },
      })
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  const lessonIds = course.courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => lesson.id),
  );

  const proposed = await prisma.contentFix.findMany({
    distinct: ["unitId"],
    select: { unitId: true },
    where: { organizationId: editor.organizationId, status: "proposed", unitId: { in: lessonIds } },
  });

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
      outline: toOutline(course.outlineStatus),
      problemId: course.brandProblems[0]?.id ?? null,
      teamOnly: course.visibility === "private",
      title: course.title,
    },
    status: "ready",
    subscribed: editor.subscribed,
  };
}
