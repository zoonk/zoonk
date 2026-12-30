import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type StagePlace } from "./stage-rows";

export type StagesLinks = {
  chapter: (chapterId: string) => string;
  course: (course: { brandSlug: string; courseSlug: string }) => string;
  exam: string | null;
  focusTest: string;
  levelTest: string;
  placementTest: string;
  /** Null for a place that opens nothing. */
  place: (place: StagePlace) => string | null;
  /** A subject's own page. */
  subject: (key: string) => string;
  /** All stages with only one subject's, or with all of them. */
  view: (subject: string | null) => string;
};

export function getPlanLibraryCourse(
  plan: Pick<PlanPathView, "course">,
): { brandSlug: string; courseSlug: string } | null {
  const { course } = plan;

  return course?.brandSlug && course.planChapterCount > 0
    ? { brandSlug: course.brandSlug, courseSlug: course.courseSlug }
    : null;
}
