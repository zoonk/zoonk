import "server-only";
import { type CourseGetPayload, type Organization, getListedCourseWhere, prisma } from "@zoonk/db";
import { clampQueryItems, escapeLike } from "@zoonk/db/utils";
import { DEFAULT_SEARCH_LIMIT } from "@zoonk/utils/search";
import { normalizeString } from "@zoonk/utils/string";

type CourseSearchRow = CourseGetPayload<{ include: { organization: true } }>;

type CourseWithOrganization = Omit<CourseSearchRow, "organization"> & {
  organization: Organization;
};

type CourseSearchWhere = ReturnType<typeof getListedCourseWhere>;

function hasCourseSearchOrganization(course: CourseSearchRow): course is CourseWithOrganization {
  return course.organization !== null;
}

/** A course is also found by the titles the catalog lists under it: "Língua Inglesa" finds "Inglês". */
function matchesTitle(
  title: CourseSearchWhere,
  listedTitle: CourseSearchWhere = title,
): CourseSearchWhere {
  return { OR: [title, { listsCourses: { some: listedTitle } }] };
}

/**
 * A listed title isn't on the card, so it matches only where a word starts: "ing" finds "Inglês" by
 * "Língua Inglesa", never "Francês" by the "ing" in "Língua Francesa".
 */
function containsTitle(normalizedSearch: string): CourseSearchWhere {
  const words = escapeLike(normalizedSearch);
  const mode = "insensitive" as const;

  return matchesTitle(
    { normalizedTitle: { contains: words, mode } },
    {
      OR: [
        { normalizedTitle: { mode, startsWith: words } },
        { normalizedTitle: { contains: ` ${words}`, mode } },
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
      prisma.course.findMany({
        include: { organization: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take,
        where,
      }),
    ),
  );

  return pages
    .flat()
    .filter((course) => hasCourseSearchOrganization(course))
    .slice(0, take);
}
