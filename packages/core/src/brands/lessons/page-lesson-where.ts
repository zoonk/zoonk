import { type Filter, getAddressWhere } from "@zoonk/db";
import { LISTED_COURSE } from "../academy/listed-course";

export const LIVE_PAGE = {
  brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true }, state: "ready" },
  kind: "brand",
} satisfies Filter<"organizations">;

export const liveCompanyWhere = (brandSlug: string) =>
  ({ ...getAddressWhere(brandSlug), ...LIVE_PAGE }) satisfies Filter<"organizations">;

/** Every course that `organization`'s live page shows. */
export const pageCourseWhere = (organization: Filter<"organizations">) =>
  ({
    academyCourse: LISTED_COURSE,
    organization: { ...organization, ...LIVE_PAGE },
  }) satisfies Filter<"courses">;

export const pageLessonWhere = ({ brandSlug, lessonId }: { brandSlug: string; lessonId: string }) =>
  ({
    chapters: { chapter: { courses: { course: pageCourseWhere(getAddressWhere(brandSlug)) } } },
    contentStatus: "completed",
    id: lessonId,
  }) satisfies Filter<"lessons">;
