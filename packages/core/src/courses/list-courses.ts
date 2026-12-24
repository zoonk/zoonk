// @ts-nocheck
import "server-only";
import { db } from "@zoonk/db/drizzle/client";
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

type CoursePosition = { createdAt: Date; id: string };

const listed = {
  NOT: { organization: { brandSites: { removedAt: { isNotNull: true } } } },
  description: { isNotNull: true },
  isPublished: true,
  organization: { kind: "brand" },
  visibility: "public",
};

function findCourseCards({
  after,
  category,
  language,
  offset,
  take,
}: {
  after?: CoursePosition;
  category?: CourseCategory;
  language: string;
  offset?: number;
  take: number;
}) {
  return db.query.courses
    .findMany({
      columns: { audience: true, description: true, id: true, imageUrl: true, instrument: true, landingPage: true, language: true, slug: true, targetLanguage: true, title: true },
      limit: take,
      offset: offset === undefined ? undefined : Math.max(Math.trunc(offset), 0),
      orderBy: { createdAt: "desc", id: "desc" },
      where: { ...listed, language, ...(category && { courseCategories: { category } }), ...(after && { RAW: (t, { sql }) => sql`(${t.createdAt}, ${t.id}) < (${sql.param(after.createdAt, t.createdAt)}, ${after.id})` }) },
      with: {
        courseCategories: { columns: { category: true, createdAt: true }, limit: 1, orderBy: { createdAt: "asc" } },
        organization: { columns: { id: true, logo: true, name: true, slug: true } },
      },
    })
    .then((rows) => rows.map(({ courseCategories: categories, ...course }) => ({ ...course, categories })));
}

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
      : await db.query.courses.findMany({ columns: { audience: true, title: true }, where: { ...listed, language, title: { in: titles } } });

  const listedKeys = new Set(sharing.map((course) => getTwinKey(course)));

  return new Set(
    sharing
      .filter((course) =>
        listedKeys.has(
          getTwinKey({
            audience: course.audience === "practitioner" ? null : "practitioner",
            title: course.title,
          }),
        ),
      )
      .map((course) => getTwinKey(course)),
  );
}

async function findCourses({ language, ...page }: Parameters<typeof findCourseCards>[0]) {
  const courses = await findCourseCards({ language, ...page });
  const twins = await findAudienceTwins({ courses, language });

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

  const after = params.cursor
    ? ((await db.query.courses.findFirst({ columns: { createdAt: true, id: true }, where: { id: params.cursor } })) ?? null)
    : undefined;

  if (after === null) {
    return [];
  }

  return findCourses({
    after,
    category: params.category,
    language: params.language,
    take: clampQueryItems(params.limit ?? LIST_COURSES_LIMIT),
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
