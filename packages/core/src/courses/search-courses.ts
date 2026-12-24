import "server-only";
import {
  type Filter,
  type Organization,
  and,
  countRows,
  getListedCourseWhere,
  likePattern,
  not,
  prisma,
} from "@zoonk/db";
import { clampQueryItems } from "@zoonk/db/utils";
import { DEFAULT_SEARCH_LIMIT } from "@zoonk/utils/search";
import { normalizeString } from "@zoonk/utils/string";

function findCourseRows({
  limit,
  offset,
  where,
}: {
  limit: number;
  offset: number;
  where: Filter<"Course">;
}) {
  return prisma.orm.public.Course.where(where)
    .orderBy([(course) => course.createdAt.desc(), (course) => course.id.desc()])
    .offset(offset)
    .limit(limit)
    .include("organization")
    .all();
}

type CourseSearchRow = Awaited<ReturnType<typeof findCourseRows>>[number];

type CourseWithOrganization = Omit<CourseSearchRow, "organization"> & {
  organization: Organization;
};

type SearchCoursesParams = {
  filterByLanguage?: boolean;
  query: string;
  language?: string;
  limit?: number;
  offset?: number;
};

type CourseSearchSegment = { skip: number; take: number; where: Filter<"Course"> };

function hasCourseSearchOrganization(course: CourseSearchRow): course is CourseWithOrganization {
  return course.organization !== null;
}

function getCourseSearchBuckets({
  baseWhere,
  filterByLanguage,
  language,
  normalizedSearch,
}: {
  baseWhere: Filter<"Course">;
  filterByLanguage?: boolean;
  language?: string;
  normalizedSearch: string;
}): Filter<"Course">[] {
  const exactMatchWhere: Filter<"Course"> = (course, tools) =>
    and(baseWhere(course, tools), course.normalizedTitle.eq(normalizedSearch));

  const containsMatchWhere: Filter<"Course"> = (course, tools) =>
    and(
      baseWhere(course, tools),
      not(course.normalizedTitle.eq(normalizedSearch)),
      course.normalizedTitle.ilike(likePattern.contains(normalizedSearch)),
    );

  if (!language || filterByLanguage) {
    return [exactMatchWhere, containsMatchWhere];
  }

  return [
    (course, tools) => and(exactMatchWhere(course, tools), course.language.eq(language)),
    (course, tools) => and(containsMatchWhere(course, tools), course.language.eq(language)),
    (course, tools) => and(exactMatchWhere(course, tools), course.language.neq(language)),
    (course, tools) => and(containsMatchWhere(course, tools), course.language.neq(language)),
  ];
}

function sumCourseSearchResults(counts: number[]): number {
  return counts.reduce((total, count) => total + count, 0);
}

function getCourseSearchSegment({
  bucketCount,
  bucketCounts,
  bucketIndex,
  limit,
  offset,
  where,
}: {
  bucketCount: number;
  bucketCounts: number[];
  bucketIndex: number;
  limit: number;
  offset: number;
  where: Filter<"Course">;
}): CourseSearchSegment | null {
  const bucketStart = sumCourseSearchResults(bucketCounts.slice(0, bucketIndex));
  const bucketEnd = bucketStart + bucketCount;
  const pageEnd = offset + limit;
  const overlapStart = Math.max(bucketStart, offset);
  const overlapEnd = Math.min(bucketEnd, pageEnd);

  if (overlapStart >= overlapEnd) {
    return null;
  }

  return { skip: overlapStart - bucketStart, take: overlapEnd - overlapStart, where };
}

function isCourseSearchSegment(
  segment: CourseSearchSegment | null,
): segment is CourseSearchSegment {
  return segment !== null;
}

function getCourseSearchSegments({
  bucketCounts,
  buckets,
  limit,
  offset,
}: {
  bucketCounts: number[];
  buckets: Filter<"Course">[];
  limit: number;
  offset: number;
}): CourseSearchSegment[] {
  return buckets
    .map((where, bucketIndex) =>
      getCourseSearchSegment({
        bucketCount: bucketCounts[bucketIndex] ?? 0,
        bucketCounts,
        bucketIndex,
        limit,
        offset,
        where,
      }),
    )
    .filter((segment) => isCourseSearchSegment(segment));
}

async function searchFirstCourseRows({
  buckets,
  limit,
}: {
  buckets: Filter<"Course">[];
  limit: number;
}): Promise<CourseWithOrganization[]> {
  const pages = await Promise.all(
    buckets.map((where) => findCourseRows({ limit, offset: 0, where })),
  );

  return pages
    .flat()
    .filter((course) => hasCourseSearchOrganization(course))
    .slice(0, limit);
}

async function searchCourseRows({
  filterByLanguage,
  language,
  limit,
  normalizedSearch,
  offset,
}: {
  filterByLanguage?: boolean;
  language?: string;
  limit: number;
  normalizedSearch: string;
  offset: number;
}): Promise<CourseWithOrganization[]> {
  const baseWhere = getListedCourseWhere(
    filterByLanguage && language ? (course) => course.language.eq(language) : undefined,
  );

  const buckets = getCourseSearchBuckets({
    baseWhere,
    filterByLanguage,
    language,
    normalizedSearch,
  });

  if (offset === 0) {
    return searchFirstCourseRows({ buckets, limit });
  }

  const bucketCounts = await Promise.all(
    buckets.map((where) => countRows(prisma.orm.public.Course.where(where))),
  );

  const segments = getCourseSearchSegments({ bucketCounts, buckets, limit, offset });

  const pages = await Promise.all(
    segments.map(({ skip, take, where }) => findCourseRows({ limit: take, offset: skip, where })),
  );

  return pages.flat().filter((course) => hasCourseSearchOrganization(course));
}

export async function searchCourses(
  params: SearchCoursesParams,
): Promise<CourseWithOrganization[]> {
  const normalizedSearch = normalizeString(params.query);

  if (!normalizedSearch) {
    return [];
  }

  return searchCourseRows({
    filterByLanguage: params.filterByLanguage,
    language: params.language,
    limit: clampQueryItems(params.limit ?? DEFAULT_SEARCH_LIMIT),
    normalizedSearch,
    offset: Math.max(Math.trunc(params.offset ?? 0), 0),
  });
}
