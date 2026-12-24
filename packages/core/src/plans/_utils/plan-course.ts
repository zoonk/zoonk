import "server-only";
import { CourseLevel, type Goal, type PlanItem, and, or, prisma } from "@zoonk/db";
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
      ? await prisma.orm.public.Lesson.where((row) => row.id.in(lessonIds))
          .select("homeChapterId")
          .all()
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
  const { primaryCourseId } = goal;

  if (!primaryCourseId) {
    return { course: null, field: null };
  }

  const [course, chapterIds] = await Promise.all([
    prisma.orm.public.Course.where((row) =>
      and(or(row.visibility.eq("public"), row.userId.eq(goal.userId)), row.id.eq(primaryCourseId)),
    )
      .select(
        "format",
        "id",
        "instrument",
        "isPublished",
        "model",
        "productId",
        "slug",
        "targetLanguage",
        "title",
        "userId",
        "visibility",
      )
      .include("courseChapters", (courseChapters) => courseChapters.select("chapterId", "level"))
      .include("organization", (organization) => organization.select("slug"))
      .first(),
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
