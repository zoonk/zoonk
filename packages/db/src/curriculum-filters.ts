import { type BrandSite, type Course, type Filter } from "./index";

export function getPublishedCourseWhere(where: Filter<"courses"> = {}): Filter<"courses"> {
  return { ...where, isPublished: true };
}

/** The organization at an address, today's or one its company's page had before. */
export function getAddressWhere(slug: string): Filter<"organizations"> {
  return { OR: [{ slug }, { pastAddresses: { slug } }] };
}

export function getCourseRouteWhere({
  brandSlug,
  courseSlug,
}: {
  brandSlug: string;
  courseSlug: string;
}): Filter<"courses"> {
  return getPublishedCourseWhere({
    organization: { ...getAddressWhere(brandSlug), kind: "brand" },
    slug: courseSlug,
  });
}

/**
 * Courses for new people to find. A company's leave with its page, and one listed as another leaves
 * for it; whoever has a plan keeps theirs. One written for a stage belongs to schools, so nobody
 * finds it here.
 */
export function getOpenCourseWhere(where: Filter<"courses"> = {}): Filter<"courses"> {
  return getPublishedCourseWhere({
    // Nested, so a condition added on top never replaces it.
    AND: [
      where,
      { listedAsId: { isNull: true } },
      { stage: { isNull: true } },
      { NOT: { organization: { brandSite: { removedAt: { isNotNull: true } } } } },
    ],
  });
}

/**
 * A shared course made for a guest's goal is published before its details, which wait for a learner
 * with an account, so listing also needs the details.
 */
export function getListedCourseWhere(where: Filter<"courses"> = {}): Filter<"courses"> {
  return getOpenCourseWhere({
    ...where,
    description: { isNotNull: true },
    organization: { kind: "brand" },
    visibility: "public",
  });
}

export function isListedCourse(
  course: Pick<Course, "description" | "isPublished" | "listedAsId" | "stage" | "visibility"> & {
    organization: { brandSite: Pick<BrandSite, "removedAt"> | null } | null;
  },
): boolean {
  return (
    course.isPublished &&
    course.listedAsId === null &&
    course.stage === null &&
    course.visibility === "public" &&
    course.description !== null &&
    !course.organization?.brandSite?.removedAt
  );
}
