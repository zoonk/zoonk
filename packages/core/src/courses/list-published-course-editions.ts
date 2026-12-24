import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";

export async function findPublishedCourseEditions(familyId: string) {
  return prisma.orm.public.Course.where({
    familyId,
    isPublished: true,
    userId: null,
    visibility: "public",
  })
    .orderBy((row) => row.language.asc())
    .select("audience", "country", "format", "id", "language", "slug", "targetLanguage", "title")
    .include("organization", (organization) => organization.select("slug"))
    .all();
}

async function getCachedCourseEditions(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  const course = await prisma.orm.public.Course.where({ id: courseId }).select("familyId").first();

  if (!course?.familyId) {
    return [];
  }

  const [members, editions] = await Promise.all([
    prisma.orm.public.Course.where({ familyId: course.familyId }).select("id").all(),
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
