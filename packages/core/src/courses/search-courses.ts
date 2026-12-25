import "server-only";
import {
  type Course,
  type Filter,
  type Organization,
  db,
  desc,
  getListedCourseWhere,
  matching,
  tables,
} from "@zoonk/db";
import { clampQueryItems, escapeLike } from "@zoonk/db/utils";
import { DEFAULT_SEARCH_LIMIT } from "@zoonk/utils/search";
import { normalizeString } from "@zoonk/utils/string";
import { getSearchLanguageFilter } from "../_utils/search-language-filter";

type CourseSearchRow = Course & { organization: Organization | null };

type CourseWithOrganization = Course & { organization: Organization };

type SearchCoursesParams = {
  filterByLanguage?: boolean;
  query: string;
  language?: string;
  limit?: number;
  offset?: number;
};

type CourseSearchBucket = { count: number; where: Filter<"courses"> };

type CourseSearchSegment = { skip: number; take: number; where: Filter<"courses"> };

function hasCourseSearchOrganization(course: CourseSearchRow): course is CourseWithOrganization {
  return course.organization !== null;
}

/** A course is also found by the titles the catalog lists under it: "Língua Inglesa" finds "Inglês". */
function matchesTitle(
  title: Filter<"courses">,
  listedTitle: Filter<"courses"> = title,
): Filter<"courses"> {
  return { OR: [title, { listsCourses: listedTitle }] };
}

/**
 * A listed title isn't on the card, so it matches only where a word starts: "ing" finds "Inglês" by
 * "Língua Inglesa", never "Francês" by the "ing" in "Língua Francesa".
 */
function containsTitle(normalizedSearch: string): Filter<"courses"> {
  const words = escapeLike(normalizedSearch);

  return matchesTitle(
    { normalizedTitle: { ilike: `%${words}%` } },
    {
      OR: [
        { normalizedTitle: { ilike: `${words}%` } },
        { normalizedTitle: { ilike: `% ${words}%` } },
      ],
    },
  );
}

function getCourseSearchBuckets({
  baseWhere,
  filterByLanguage,
  language,
  normalizedSearch,
}: {
  baseWhere: Filter<"courses">;
  filterByLanguage?: boolean;
  language?: string;
  normalizedSearch: string;
}): Filter<"courses">[] {
  const isExactMatch = matchesTitle({ normalizedTitle: normalizedSearch });
  const exactMatchWhere = { ...baseWhere, ...isExactMatch };

  const containsMatchWhere = {
    ...baseWhere,
    NOT: isExactMatch,
    ...containsTitle(normalizedSearch),
  };

  if (!language || filterByLanguage) {
    return [exactMatchWhere, containsMatchWhere];
  }

  return [
    { ...exactMatchWhere, language },
    { ...containsMatchWhere, language },
    { ...exactMatchWhere, language: { ne: language } },
    { ...containsMatchWhere, language: { ne: language } },
  ];
}

function sumCourseSearchResults(buckets: CourseSearchBucket[]): number {
  return buckets.reduce((total, bucket) => total + bucket.count, 0);
}

function getCourseSearchSegment({
  bucket,
  bucketsBefore,
  limit,
  offset,
}: {
  bucket: CourseSearchBucket;
  bucketsBefore: CourseSearchBucket[];
  limit: number;
  offset: number;
}): CourseSearchSegment | null {
  const bucketStart = sumCourseSearchResults(bucketsBefore);
  const bucketEnd = bucketStart + bucket.count;
  const pageEnd = offset + limit;
  const overlapStart = Math.max(bucketStart, offset);
  const overlapEnd = Math.min(bucketEnd, pageEnd);

  if (overlapStart >= overlapEnd) {
    return null;
  }

  return { skip: overlapStart - bucketStart, take: overlapEnd - overlapStart, where: bucket.where };
}

function isCourseSearchSegment(
  segment: CourseSearchSegment | null,
): segment is CourseSearchSegment {
  return segment !== null;
}

function getCourseSearchSegments({
  buckets,
  limit,
  offset,
}: {
  buckets: CourseSearchBucket[];
  limit: number;
  offset: number;
}): CourseSearchSegment[] {
  return buckets
    .map((bucket, index) =>
      getCourseSearchSegment({ bucket, bucketsBefore: buckets.slice(0, index), limit, offset }),
    )
    .filter((segment) => isCourseSearchSegment(segment));
}

async function searchFirstCourseRows({
  buckets,
  limit,
}: {
  buckets: Filter<"courses">[];
  limit: number;
}): Promise<CourseWithOrganization[]> {
  const pages = await Promise.all(
    buckets.map((where) =>
      db.query.courses.findMany({
        limit,
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where,
        with: { organization: true },
      }),
    ),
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
  const baseWhere = getListedCourseWhere(getSearchLanguageFilter({ filterByLanguage, language }));

  const buckets = getCourseSearchBuckets({
    baseWhere,
    filterByLanguage,
    language,
    normalizedSearch,
  });

  if (offset === 0) {
    return searchFirstCourseRows({ buckets, limit });
  }

  const countedBuckets = await Promise.all(
    buckets.map(async (where) => ({
      count: await db.$count(tables.courses, matching.courses(where)),
      where,
    })),
  );

  const segments = getCourseSearchSegments({ buckets: countedBuckets, limit, offset });

  const pages = await Promise.all(
    segments.map((segment) =>
      db.query.courses.findMany({
        limit: segment.take,
        offset: segment.skip,
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: segment.where,
        with: { organization: true },
      }),
    ),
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
