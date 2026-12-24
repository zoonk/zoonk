import "server-only";
import { asc, db, desc, getListedCourseWhere } from "@zoonk/db";
import { clampQueryItems } from "@zoonk/db/utils";
import { type CourseCategory } from "@zoonk/utils/categories";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { getCoursePromise } from "./course-landing-page";

export const LIST_COURSES_LIMIT = 20;

type ListCoursesInput = {
  category?: CourseCategory;
  cursor?: string;
  language: string;
  limit?: number;
};

type ListCoursesPageInput = Omit<ListCoursesInput, "cursor"> & { offset?: number };

type CourseListRow = Awaited<ReturnType<typeof findCourseCards>>[number];

type PublishedBrandCourse = Omit<CourseListRow, "organization"> & {
  organization: NonNullable<CourseListRow["organization"]>;
};

function hasBrandOrganization(course: CourseListRow): course is PublishedBrandCourse {
  return course.organization !== null;
}

function getTwinKey(course: Pick<CourseListRow, "audience" | "title">): string {
  return `${course.audience ?? "general"}:${course.title}`;
}

/**
 * The keys of listed courses another listed course shares a title with, written for the other
 * audience, wherever either sits in the list: each says whom it's for, so neither reads as a copy.
 */
async function findAudienceTwins({
  courses,
  language,
}: {
  courses: readonly Pick<CourseListRow, "audience" | "title">[];
  language: string;
}): Promise<Set<string>> {
  const titles = [...new Set(courses.map((course) => course.title))];

  const sharing =
    titles.length === 0
      ? []
      : await db.query.courses.findMany({
          columns: { audience: true, title: true },
          where: getListedCourseWhere({ language, title: { in: titles } }),
        });

  const listed = new Set(sharing.map((course) => getTwinKey(course)));

  return new Set(
    sharing
      .filter((course) =>
        listed.has(
          getTwinKey({
            audience: course.audience === "practitioner" ? null : "practitioner",
            title: course.title,
          }),
        ),
      )
      .map((course) => getTwinKey(course)),
  );
}

function findCourseCards({
  category,
  cursor,
  language,
  offset,
  take,
}: {
  category?: CourseCategory;
  cursor?: string;
  language: string;
  offset?: number;
  take: number;
}) {
  return db.query.courses.findMany({
    columns: {
      audience: true,
      description: true,
      id: true,
      imageUrl: true,
      instrument: true,
      landingPage: true,
      language: true,
      slug: true,
      targetLanguage: true,
      title: true,
    },
    limit: take,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    ...(offset !== undefined && { offset: Math.max(Math.trunc(offset), 0) }),
    where: getListedCourseWhere({
      language,
      ...(category && { categories: { category } }),
      ...(cursor && {
        RAW: (row, { sql }) =>
          sql`(${row.createdAt}, ${row.id}) < (SELECT last.created_at, last.id FROM courses AS last WHERE last.id = ${cursor}::uuid)`,
      }),
    }),
    with: {
      categories: {
        columns: { category: true, createdAt: true },
        limit: 1,
        orderBy: (row) => [asc(row.createdAt), asc(row.category)],
      },
      organization: { columns: { id: true, logo: true, name: true, slug: true } },
    },
  });
}

async function findCourses(page: Parameters<typeof findCourseCards>[0]) {
  const courses = await findCourseCards(page);
  const twins = await findAudienceTwins({ courses, language: page.language });

  return courses
    .filter((course) => hasBrandOrganization(course))
    .map(({ landingPage, ...course }) => ({
      ...course,
      audienceTwin: twins.has(getTwinKey(course)),
      promise: getCoursePromise({ description: course.description, landingPage }),
    }));
}

export async function listCourses(params: ListCoursesInput) {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const limit = clampQueryItems(params.limit ?? LIST_COURSES_LIMIT);

  return findCourses({
    category: params.category,
    cursor: params.cursor,
    language: params.language,
    take: limit,
  });
}

/** Returns at most 100 courses; hasMore indicates another page. */
export async function listCoursesPage(
  params: ListCoursesPageInput,
): Promise<{ courses: CourseWithOrg[]; hasMore: boolean }> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const limit = clampQueryItems(params.limit ?? LIST_COURSES_LIMIT);

  const courses = await findCourses({
    category: params.category,
    language: params.language,
    offset: params.offset,
    take: limit + 1,
  });

  return { courses: courses.slice(0, limit), hasMore: courses.length > limit };
}

export type CourseWithOrg = Awaited<ReturnType<typeof listCourses>>[number];
