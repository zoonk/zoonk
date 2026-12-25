import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";

export async function findPublishedCourseEditions(familyId: string) {
  return db.query.courses.findMany({
    columns: {
      audience: true,
      country: true,
      format: true,
      id: true,
      language: true,
      slug: true,
      targetLanguage: true,
      title: true,
    },
    orderBy: { language: "asc" },
    where: { familyId, isPublished: true, userId: { isNull: true }, visibility: "public" },
    with: { organization: { columns: { slug: true } } },
  });
}

async function getCachedCourseEditions(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  const course = await db.query.courses.findFirst({
    columns: { familyId: true },
    where: { id: courseId },
  });

  if (!course?.familyId) {
    return [];
  }

  const [members, editions] = await Promise.all([
    db.query.courses.findMany({ columns: { id: true }, where: { familyId: course.familyId } }),
    findPublishedCourseEditions(course.familyId),
  ]);

  // The write that lists an edition expires only that course's tag, so unlisted members are tagged too.
  cacheTag(...members.map((member) => getCourseCacheTag(member.id)));

  return editions.map(({ organization, id, language, slug, title }) => ({
    brandSlug: organization?.slug ?? null,
    courseSlug: slug,
    id,
    language,
    title,
  }));
}

/** Includes the requested course; each language edition has its own slug. */
export async function listPublishedCourseEditions({ courseId }: { courseId: string }) {
  if (!isUuid(courseId)) {
    return [];
  }

  return getCachedCourseEditions(courseId);
}

export async function listCourseEditionLinks(courseId: string) {
  const editions = await listPublishedCourseEditions({ courseId });

  return editions.flatMap((edition) =>
    edition.brandSlug ? [{ ...edition, brandSlug: edition.brandSlug }] : [],
  );
}
