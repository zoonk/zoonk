import { type Course, found } from "@zoonk/db";
import { pickAvailableSlug } from "@zoonk/utils/string";
import { type GuestLinkContext } from "./merge-keyed-rows";

type CourseSlug = Pick<Course, "id" | "slug">;

/** Reserve unchanged guest slugs too, so renaming a clash doesn't take another guest course's URL. */
function allocateTransfer({
  course,
  guestCourses,
  taken,
  transfers,
}: {
  course: CourseSlug;
  guestCourses: CourseSlug[];
  taken: string[];
  transfers: CourseSlug[];
}): CourseSlug {
  return {
    id: course.id,
    slug: pickAvailableSlug({
      base: course.slug,
      taken: [
        ...taken,
        ...guestCourses.filter((row) => row.id !== course.id).map((row) => row.slug),
        ...transfers.map((row) => row.slug),
      ],
    }),
  };
}

/**
 * Requires the caller's destination home lock. Don't take the source home lock here: a writer may
 * hold it while waiting for the guest's user row.
 */
export async function movePrivateCourses({ guestUserId, transaction, userId }: GuestLinkContext) {
  const courses = await transaction.orm.public.Course.where({ userId: guestUserId })
    .select("id", "slug")
    .orderBy((row) => row.id.asc())
    .all();

  if (courses.length === 0) {
    return;
  }

  const accountCourses = await transaction.orm.public.Course.where({ userId }).select("slug").all();

  const taken = accountCourses.map((course) => course.slug);

  const transfers: CourseSlug[] = [];

  for (const course of courses) {
    transfers.push(allocateTransfer({ course, guestCourses: courses, taken, transfers }));
  }

  await Promise.all(
    transfers.map((course) =>
      found(
        transaction.orm.public.Course.where({ id: course.id }).updateAll({
          slug: course.slug,
          userId,
        }),
      ),
    ),
  );
}
