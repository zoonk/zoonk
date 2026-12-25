import "server-only";
import {
  type Course,
  type Filter,
  type Organization,
  db,
  desc,
  getListedCourseWhere,
} from "@zoonk/db";
import { clampQueryItems, escapeLike } from "@zoonk/db/utils";
import { DEFAULT_SEARCH_LIMIT } from "@zoonk/utils/search";
import { normalizeString } from "@zoonk/utils/string";

type CourseSearchRow = Course & { organization: Organization | null };

type CourseWithOrganization = Course & { organization: Organization };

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

export async function searchCourses({
  language,
  limit = DEFAULT_SEARCH_LIMIT,
  query,
}: {
  language: string;
  limit?: number;
  query: string;
}): Promise<CourseWithOrganization[]> {
  const normalizedSearch = normalizeString(query);

  if (!normalizedSearch) {
    return [];
  }

  const take = clampQueryItems(limit);
  const listed = getListedCourseWhere({ language });
  const isExactMatch = matchesTitle({ normalizedTitle: normalizedSearch });

  const exactThenContains = [
    { ...listed, ...isExactMatch },
    { ...listed, NOT: isExactMatch, ...containsTitle(normalizedSearch) },
  ];

  const pages = await Promise.all(
    exactThenContains.map((where) =>
      db.query.courses.findMany({
        limit: take,
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where,
        with: { organization: true },
      }),
    ),
  );

  return pages
    .flat()
    .filter((course) => hasCourseSearchOrganization(course))
    .slice(0, take);
}
