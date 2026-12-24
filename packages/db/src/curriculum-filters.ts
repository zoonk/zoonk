import { type BrandSite, type Course, type Prisma } from "./generated/prisma/client";

export function getPublishedCourseWhere(
  where: Prisma.CourseWhereInput = {},
): Prisma.CourseWhereInput {
  return { ...where, isPublished: true };
}

/** The organization at an address, today's or one its company's page had before. */
export function getAddressWhere(slug: string): Prisma.OrganizationWhereInput {
  return { OR: [{ slug }, { pastAddresses: { some: { slug } } }] };
}

export function getCourseRouteWhere({
  brandSlug,
  courseSlug,
}: {
  brandSlug: string;
  courseSlug: string;
}): Prisma.CourseWhereInput {
  return getPublishedCourseWhere({
    organization: { ...getAddressWhere(brandSlug), kind: "brand" },
    slug: courseSlug,
  });
}

/** A course steps aside for the one it's listed as only once people can find that one. */
const LISTED_AS_ANOTHER = { listedAs: { description: { not: null }, isPublished: true } };

/**
 * Courses for new people to find. A company's leave with its page, and one listed as another leaves
 * for it; whoever has a plan keeps theirs.
 */
export function getOpenCourseWhere(where: Prisma.CourseWhereInput = {}): Prisma.CourseWhereInput {
  return getPublishedCourseWhere({
    // Nested, so a condition added on top never replaces it.
    AND: [
      where,
      { NOT: LISTED_AS_ANOTHER },
      { NOT: { organization: { brandSite: { removedAt: { not: null } } } } },
    ],
  });
}

/**
 * A shared course made for a guest's goal is published before its details, which wait for a learner
 * with an account, so listing also needs the details.
 */
export function getListedCourseWhere(where: Prisma.CourseWhereInput = {}): Prisma.CourseWhereInput {
  return getOpenCourseWhere({
    ...where,
    description: { not: null },
    organization: { kind: "brand" },
    visibility: "public",
  });
}

export function isListedCourse(
  course: Pick<Course, "description" | "isPublished" | "visibility"> & {
    listedAs: Pick<Course, "description" | "isPublished"> | null;
    organization: { brandSite: Pick<BrandSite, "removedAt"> | null } | null;
  },
): boolean {
  return (
    course.isPublished &&
    !(course.listedAs?.isPublished && course.listedAs.description !== null) &&
    course.visibility === "public" &&
    course.description !== null &&
    !course.organization?.brandSite?.removedAt
  );
}
