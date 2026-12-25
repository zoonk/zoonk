import "server-only";
import {
  type CourseFormat,
  type GenerationStatus,
  type TransactionClient,
  asc,
  db,
} from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { MASTERY_LEVELS } from "../../library/courses/course-levels";
import { type PlanGraph } from "../../plans/path/plan-state";
import { type CourseOutlineChapter } from "./course-plan-graph";
import { getExamCourseSkills } from "./exam-course-skills";

export async function loadCourseOutline(
  { courseId, userId }: { courseId: string; userId: string | null },
  client: TransactionClient = db,
): Promise<CourseOutlineChapter[]> {
  const visible = libraryRowsVisibleTo(userId);

  const placements = await client.query.courseChapters.findMany({
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { chapter: visible, courseId },
    with: {
      chapter: {
        columns: {},
        with: {
          goalSkills: {
            columns: {},
            orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
            where: { skill: visible },
            with: { skill: { columns: { id: true, name: true } } },
          },
          lessons: {
            columns: {},
            orderBy: { position: "asc" },
            where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
            with: {
              lesson: {
                columns: { id: true },
                with: {
                  skills: {
                    columns: {},
                    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
                    where: { skill: visible },
                    with: { skill: { columns: { id: true, name: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return placements.map((placement) => ({
    area: placement.area,
    chapterId: placement.chapterId,
    lessonIds: placement.chapter.lessons.map((entry) => entry.lesson.id),
    lessons: placement.chapter.lessons.map((entry) => entry.lesson.skills.map((row) => row.skill)),
    level: placement.level,
    position: placement.position,
    tags: placement.chapter.goalSkills.map((row) => row.skill),
  }));
}

function isSettledOutline({
  chapters,
  outlineStatus,
}: {
  chapters: readonly Pick<CourseOutlineChapter, "lessonIds">[];
  outlineStatus: GenerationStatus | null;
}): boolean {
  const settled = outlineStatus === null || outlineStatus === "completed";
  return settled && chapters.every((chapter) => chapter.lessonIds.length > 0);
}

function coversEveryLevel({
  chapters,
  outlineStatus,
}: {
  chapters: readonly Pick<CourseOutlineChapter, "lessonIds" | "level">[];
  outlineStatus: GenerationStatus | null;
}): boolean {
  if (!isSettledOutline({ chapters, outlineStatus })) {
    return false;
  }

  const levels = new Set(chapters.map((chapter) => chapter.level));
  return MASTERY_LEVELS.every((level) => levels.has(level));
}

function coversExamSkills({
  chapters,
  courseFormat,
  courseId,
  examGraph,
  outlineStatus,
}: {
  chapters: readonly Pick<CourseOutlineChapter, "lessonIds" | "lessons" | "level" | "tags">[];
  courseFormat: CourseFormat;
  courseId: string;
  examGraph: PlanGraph;
  outlineStatus: GenerationStatus | null;
}): boolean {
  const examSkills = getExamCourseSkills({
    course: { format: courseFormat, id: courseId },
    examGraph,
  });

  if (examSkills.length === 0) {
    return coversEveryLevel({ chapters, outlineStatus });
  }

  if (!isSettledOutline({ chapters, outlineStatus })) {
    return false;
  }

  const taught = new Set(
    chapters.flatMap((chapter) =>
      [...chapter.lessons.flat(), ...chapter.tags].map((skill) => skill.id),
    ),
  );

  return examSkills.every((skill) => taught.has(skill.skillId));
}

export function plansFromCourseOutline({
  chapterId,
  chapters,
  courseFormat,
  courseId,
  examGraph,
  isWhole = false,
  outlineStatus,
}: {
  chapterId: string | null;
  chapters: readonly CourseOutlineChapter[];
  courseFormat: CourseFormat;
  courseId: string;
  examGraph: PlanGraph | null;
  /** Nothing is missing from its outline (`isWholeCourse`), whatever levels it has. */
  isWhole?: boolean;
  outlineStatus: GenerationStatus | null;
}): boolean {
  if (chapterId) {
    return true;
  }

  if (isWhole) {
    return chapters.length > 0 && isSettledOutline({ chapters, outlineStatus });
  }

  return examGraph
    ? coversExamSkills({ chapters, courseFormat, courseId, examGraph, outlineStatus })
    : coversEveryLevel({ chapters, outlineStatus });
}
