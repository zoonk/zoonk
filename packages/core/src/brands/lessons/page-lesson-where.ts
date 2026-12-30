import { type Filter, getAddressWhere } from "@zoonk/db";
import { LISTED_COURSE } from "../academy/listed-course";

/** A company's page, once it's open to everyone. */
export const LIVE_PAGE = {
  brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true }, state: "ready" },
  kind: "brand",
} satisfies Filter<"organizations">;

/** The company at this address, when its page is live. */
export const liveCompanyWhere = (brandSlug: string) =>
  ({ ...getAddressWhere(brandSlug), ...LIVE_PAGE }) satisfies Filter<"organizations">;

/** A lesson on the company's page now, which anyone can open. */
export const pageLessonWhere = ({ brandSlug, lessonId }: { brandSlug: string; lessonId: string }) =>
  ({
    chapters: {
      chapter: {
        courses: {
          course: { academyCourse: LISTED_COURSE, organization: liveCompanyWhere(brandSlug) },
        },
      },
    },
    contentStatus: "completed",
    id: lessonId,
  }) satisfies Filter<"lessons">;
