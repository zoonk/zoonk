import "server-only";
import { db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getOwnPrivateCourseWhere } from "./_utils/own-private-course";
import { SAVED_SUBJECTS } from "./_utils/saved-subjects";

const courseInclude = { with: { categories: SAVED_SUBJECTS, organization: true } } as const;

async function getPublishedCourseById(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  return db.query.courses
    .findFirst({
      ...courseInclude,
      where: {
        AND: [
          // One others are listed as opens before anyone outlined it, since starting them starts it.
          { OR: [{ isPublished: true }, { listsCourses: true }] },
          {
            OR: [
              { organization: { kind: "brand" } },
              { familyId: { isNotNull: true }, userId: { isNull: true } },
            ],
          },
        ],
        id: courseId,
        visibility: "public",
      },
    })
    .then((row) => row ?? null);
}

async function getOwnPrivateCourseById(courseId: string) {
  const session = await getSession();

  if (!session) {
    return null;
  }

  return db.query.courses
    .findFirst({
      ...courseInclude,
      where: { ...getOwnPrivateCourseWhere(session.user.id), id: courseId },
    })
    .then((row) => row ?? null);
}

export async function getCourseById({ courseId }: { courseId: string }) {
  const published = await getPublishedCourseById(courseId);
  return published ?? getOwnPrivateCourseById(courseId);
}
