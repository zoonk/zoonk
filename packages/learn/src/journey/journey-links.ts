import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";

export type JourneyPathLinks = {
  call: (block: { blockId: string; sessionId: string }) => string;
  chapter: (chapterId: string) => string;
  challenge: (planItemId: string) => string;
  exam: string | null;
};

export function getPlanLibraryCourse(
  plan: Pick<PlanPathView, "course">,
): { brandSlug: string; courseSlug: string } | null {
  const { course } = plan;

  return course?.brandSlug && course.planChapterCount > 0
    ? { brandSlug: course.brandSlug, courseSlug: course.courseSlug }
    : null;
}
