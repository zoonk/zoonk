import "server-only";
import { type Filter, and, getPublishedCourseWhere, or, prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getOwnPrivateCourseWhere } from "./_utils/own-private-course";

function findCourse(courseId: string, where: Filter<"Course">) {
  return prisma.orm.public.Course.where(where)
    .where({ id: courseId })
    .include("categories")
    .include("organization")
    .first();
}

async function getPublishedCourseById(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  return findCourse(
    courseId,
    getPublishedCourseWhere((course) =>
      and(
        or(
          course.organization.some({ kind: "brand" }),
          and(course.familyId.isNotNull(), course.userId.isNull()),
        ),
        course.visibility.eq("public"),
      ),
    ),
  );
}

async function getOwnPrivateCourseById(courseId: string) {
  const session = await getSession();

  if (!session) {
    return null;
  }

  return findCourse(courseId, getOwnPrivateCourseWhere(session.user.id));
}

export async function getCourseById({ courseId }: { courseId: string }) {
  const published = await getPublishedCourseById(courseId);
  return published ?? getOwnPrivateCourseById(courseId);
}
