import "server-only";
import {
  type CourseFormat,
  type GenerationStatus,
  type TransactionClient,
  and,
  prisma,
  related,
} from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { MASTERY_LEVELS } from "../../library/courses/course-levels";
import { type PlanGraph } from "../../plans/path/plan-state";
import { type CourseOutlineChapter } from "./course-plan-graph";
import { getExamCourseSkills } from "./exam-course-skills";

export async function loadCourseOutline(
  { courseId, userId }: { courseId: string; userId: string | null },
  db: TransactionClient = prisma,
): Promise<CourseOutlineChapter[]> {
  const visible = libraryRowsVisibleTo(userId);

  const placements = await db.orm.public.CourseChapter.where({ courseId })
    .where((row) => row.chapter.some(visible))
    .orderBy([(row) => row.level.asc(), (row) => row.position.asc()])
    .include("chapter", (chapters) =>
      chapters
        .select("id")
        .include("goalSkills", (tags) =>
          tags
            .where((tag) => tag.skill.some(visible))
            .orderBy((tag) => tag.createdAt.asc())
            .select("skillId")
            .include("skill", (skills) => skills.select("id", "name")),
        )
        .include("lessons", (entries) =>
          entries
            .where((entry) =>
              entry.lesson.some((lesson) => and(visible(lesson), lesson.setAsideAt.isNull())),
            )
            .orderBy((entry) => entry.position.asc())
            .select("lessonId")
            .include("lesson", (lessons) =>
              lessons.select("id").include("skills", (tags) =>
                tags
                  .where((tag) => tag.skill.some(visible))
                  .orderBy((tag) => tag.createdAt.asc())
                  .select("skillId")
                  .include("skill", (skills) => skills.select("id", "name")),
              ),
            ),
        ),
    )
    .all();

  return placements.map((placement) => {
    const chapter = related(placement.chapter);
    const lessons = chapter.lessons.map((entry) => related(entry.lesson));

    return {
      area: placement.area,
      chapterId: placement.chapterId,
      lessonIds: lessons.map((lesson) => lesson.id),
      lessons: lessons.map((lesson) => lesson.skills.map((tag) => related(tag.skill))),
      level: placement.level,
      position: placement.position,
      tags: chapter.goalSkills.map((tag) => related(tag.skill)),
    };
  });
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
