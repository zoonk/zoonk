import "server-only";
import { getPublishedCourseWhere, prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";
import { getOwnPrivateCourseWhere } from "./_utils/own-private-course";

const courseInclude = { categories: true, organization: true };

async function getPublishedCourseById(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  return prisma.course.findFirst({
    include: courseInclude,
    where: getPublishedCourseWhere({
      OR: [{ organization: { kind: "brand" } }, { familyId: { not: null }, userId: null }],
      id: courseId,
      visibility: "public",
    }),
  });
}

async function getOwnPrivateCourseById(courseId: string) {
  const { getSession } = await import("../users/get-session");
  const session = await getSession();

  if (!session) {
    return null;
  }

  return prisma.course.findFirst({
    include: courseInclude,
    where: { ...getOwnPrivateCourseWhere(session.user.id), id: courseId },
  });
}

export async function getCourseById({ courseId }: { courseId: string }) {
  const published = await getPublishedCourseById(courseId);
  return published ?? getOwnPrivateCourseById(courseId);
}
