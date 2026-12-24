import { and, not, or } from "@prisma/orm-postgres/orm-client";
import { type Filter } from "./filter";
import { type BrandSite, type Course } from "./generated/contract/models";

const isPublished: Filter<"Course"> = (course) => course.isPublished.eq(true);

/** Published courses that also match `where`. */
export function getPublishedCourseWhere(where?: Filter<"Course">): Filter<"Course"> {
  return where
    ? (course, tools) => and(isPublished(course, tools), where(course, tools))
    : isPublished;
}

/** The organization at an address, today's or one its company's page had before. */
export function getAddressWhere(slug: string): Filter<"Organization"> {
  return (organization) =>
    or(organization.slug.eq(slug), organization.pastAddresses.some({ slug }));
}

export function getCourseRouteWhere({
  brandSlug,
  courseSlug,
}: {
  brandSlug: string;
  courseSlug: string;
}): Filter<"Course"> {
  return getPublishedCourseWhere((course, tools) =>
    and(
      course.organization.some((organization) =>
        and(getAddressWhere(brandSlug)(organization, tools), organization.kind.eq("brand")),
      ),
      course.slug.eq(courseSlug),
    ),
  );
}

const isOpen: Filter<"Course"> = (course) =>
  not(
    course.organization.some((organization) =>
      organization.brandSite.some((site) => site.removedAt.isNotNull()),
    ),
  );

/** Courses for new people to find. A company's leave with its page; whoever has a plan keeps theirs. */
export function getOpenCourseWhere(where?: Filter<"Course">): Filter<"Course"> {
  return getPublishedCourseWhere(
    where ? (course, tools) => and(isOpen(course, tools), where(course, tools)) : isOpen,
  );
}

const isListed: Filter<"Course"> = (course) =>
  and(
    course.description.isNotNull(),
    course.organization.some({ kind: "brand" }),
    course.visibility.eq("public"),
  );

/**
 * A shared course made for a guest's goal is published before its details, which wait for a learner
 * with an account, so listing also needs the details.
 */
export function getListedCourseWhere(where?: Filter<"Course">): Filter<"Course"> {
  return getOpenCourseWhere(
    where ? (course, tools) => and(isListed(course, tools), where(course, tools)) : isListed,
  );
}

export function isListedCourse(
  course: Pick<Course, "description" | "isPublished" | "visibility"> & {
    organization: { brandSite: Pick<BrandSite, "removedAt"> | null } | null;
  },
): boolean {
  return (
    course.isPublished &&
    course.visibility === "public" &&
    course.description !== null &&
    !course.organization?.brandSite?.removedAt
  );
}
