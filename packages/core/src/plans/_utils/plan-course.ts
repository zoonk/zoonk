import "server-only";
import { CourseLevel, type Goal, type PlanItem, db } from "@zoonk/db";
import { endsInCourse } from "../../goals/course-start-details";
import { isWiderField } from "../../goals/goal-breadth";
import { isWholeCourse } from "../../library/courses/whole-course";
import { type PlanCourseLevel, type PlanCourseView } from "../plan-course-contract";

const LEVEL_ORDER = Object.values(CourseLevel);

type CourseItem = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status">;

function getNextLevel(levels: readonly PlanCourseLevel[]): CourseLevel | null {
  const highest = levels.findLastIndex((level) => level.inPlan);
  return highest === -1 ? null : (levels[highest + 1]?.level ?? null);
}

async function loadPlanChapterIds(
  items: readonly Pick<PlanItem, "chapterId" | "lessonId">[],
): Promise<Set<string>> {
  const lessonIds = items.flatMap((item) =>
    !item.chapterId && item.lessonId ? item.lessonId : [],
  );

  const lessons =
    lessonIds.length > 0
      ? await db.query.lessons.findMany({
          columns: { homeChapterId: true },
          where: { id: { in: [...lessonIds] } },
        })
      : [];

  return new Set([
    ...items.flatMap((item) => item.chapterId ?? []),
    ...lessons.flatMap((lesson) => lesson.homeChapterId ?? []),
  ]);
}

export async function loadPlanCourse({
  goal,
  items,
}: {
  goal: Pick<Goal, "details" | "kind" | "primaryCourseId" | "productId" | "userId">;
  items: readonly CourseItem[];
}) {
  if (!goal.primaryCourseId) {
    return { course: null, field: null };
  }

  const [course, chapterIds] = await Promise.all([
    db.query.courses.findFirst({
      columns: {
        format: true,
        id: true,
        instrument: true,
        isPublished: true,
        model: true,
        productId: true,
        slug: true,
        targetLanguage: true,
        title: true,
        userId: true,
        visibility: true,
      },
      where: { OR: [{ visibility: "public" }, { userId: goal.userId }], id: goal.primaryCourseId },
      with: {
        courseChapters: { columns: { chapterId: true, level: true } },
        organization: { columns: { slug: true } },
      },
    }),
    loadPlanChapterIds(items),
  ]);

  if (!course) {
    return { course: null, field: null };
  }

  const isPrivate = course.visibility === "private";
  const placements = course.courseChapters;

  const levels =
    isPrivate || isWholeCourse(course)
      ? []
      : LEVEL_ORDER.map((level) => {
          const inLevel = placements.filter((placement) => placement.level === level);

          return {
            chapterCount: inLevel.length,
            inPlan: inLevel.some((placement) => chapterIds.has(placement.chapterId)),
            level,
          };
        });

  const view: PlanCourseView = {
    brandSlug: isPrivate ? null : (course.organization?.slug ?? null),
    courseId: course.id,
    courseSlug: course.slug,
    levels,
    nextLevel: endsInCourse(goal) ? null : getNextLevel(levels),
    planChapterCount: placements.filter((placement) => chapterIds.has(placement.chapterId)).length,
    title: course.title,
  };

  const { brandSlug, courseId, courseSlug, title } = view;

  const field =
    brandSlug && course.isPublished && isWiderField(goal, course)
      ? { brandSlug, courseId, courseSlug, title }
      : null;

  return { course: view, field };
}
