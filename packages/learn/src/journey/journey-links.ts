import { type PlanView } from "@zoonk/core/plans/plan-view-contract";

export type JourneyPathLinks = {
  /** A unit's call held by a study day: its setup, in that day's session. */
  call: (block: { blockId: string; sessionId: string }) => string;
  chapter: (chapterId: string) => string;
  challenge: (planItemId: string) => string;
  exam: string | null;
};

export function getPlanLibraryCourse(
  plan: PlanView,
): { brandSlug: string; courseSlug: string } | null {
  const { course } = plan;

  return course?.brandSlug && course.planChapterCount > 0
    ? { brandSlug: course.brandSlug, courseSlug: course.courseSlug }
    : null;
}
