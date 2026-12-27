import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { revalidateCourseContent } from "../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag, getCourseRouteCacheTag } from "../cache/tags";

/** Internal workflow bridge. A course or exam with no copy yet stays hidden: its page would say only a name. */
export async function publishPage(courseId: string): Promise<void> {
  const [page] = await db
    .update(tables.courses)
    .set({ isPublished: true })
    .where(
      matching.courses({
        description: { isNotNull: true },
        id: courseId,
        isPublished: false,
        visibility: "public",
      }),
    )
    .returning({ familyId: tables.courses.familyId, slug: tables.courses.slug });

  if (!page) {
    return;
  }

  const editions = page.familyId
    ? await db.query.courses.findMany({ columns: { id: true }, where: { familyId: page.familyId } })
    : [];

  revalidateCourseContent([
    COURSE_LIST_CACHE_TAG,
    getCourseRouteCacheTag({ brandSlug: AI_ORG_SLUG, courseSlug: page.slug }),
    ...new Set([courseId, ...editions.map(({ id }) => id)].map((id) => getCourseCacheTag(id))),
  ]);
}
