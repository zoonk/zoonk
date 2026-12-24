import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { academyPlanSchema } from "./academy-plan";
import { COURSE_LESSONS_SELECT, listLessonTitles } from "./course-lessons";
import { listCourseSources } from "./course-sources";
import { LISTED_COURSE } from "./listed-course";

/** Fewer than this and a product's courses share one place with the others'. */
export const OWN_LIST_COURSES = 3;

const PLACE = {
  askedId: true,
  course: { select: { imageUrl: true } },
  kind: true,
  position: true,
  product: {
    select: { id: true, name: true, slug: true, websiteDocument: { select: { title: true } } },
  },
  shelfId: true,
} as const;

/** One language's courses, while the page is in it: they stay when the company turns it off, for when it's back. */
const inLanguage = (language: string) => ({
  course: { organization: { brandSite: { languages: { has: language } } } },
  language,
});

/** What a visitor can open: not hidden or archived, and about a product the company still has. */
async function readCourses({
  organizationId,
  which,
}: {
  organizationId: string;
  which:
    | ReturnType<typeof inLanguage>
    | { OR: ({ courseId: string } | { originalId: string })[]; language: { in: string[] } };
}) {
  const rows = await prisma.academyCourse.findMany({
    select: {
      ...PLACE,
      course: {
        select: { ...COURSE_LESSONS_SELECT, id: true, imageUrl: true, slug: true, title: true },
      },
      language: true,
      line: true,
      original: { select: PLACE },
      plan: true,
    },
    where: { AND: [LISTED_COURSE, which, { course: { organizationId } }] },
  });

  const placed = rows.flatMap(({ course, language, line, original, plan: stored, ...own }) => {
    const { askedId, kind, position, product, shelfId, ...place } = original ?? { ...own, course };
    const plan = academyPlanSchema.parse(stored);

    return kind && position !== null && shelfId && product
      ? [
          {
            askedId,
            course,
            image: place.course.imageUrl,
            kind,
            language,
            line,
            plan,
            position,
            product,
            shelfId,
          },
        ]
      : [];
  });

  const sources = await listCourseSources({ courses: placed, organizationId });

  return placed
    .map(({ course, image, kind, language, line, plan, position, product, shelfId }, index) => ({
      id: course.id,
      imageUrl: image,
      kind,
      language,
      lessons: listLessonTitles(course, plan),
      line,
      position,
      product: { id: product.id, name: product.name, slug: product.slug },
      shelfId,
      slug: course.slug,
      /** For the company's dashboard alone: no public page shows it. */
      source: sources[index] ?? null,
      title: course.title,
    }))
    .toSorted((first, second) => first.position - second.position);
}

export type AcademyCourse = Awaited<ReturnType<typeof readCourses>>[number];

function groupByProduct(courses: readonly AcademyCourse[]) {
  return [...Map.groupBy(courses, ({ product }) => product.id).values()].flatMap((group) =>
    group[0] ? [{ courses: group, product: group[0].product }] : [],
  );
}

/** What the writer is still owed, so a page that shows part of it knows to look again. */
async function readWriting({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  const writes = await prisma.academyWrite.findMany({
    select: { status: true, updatedAt: true },
    where: { language, product: { archivedAt: null, organizationId } },
  });

  // A lost start is taken up again hours later, and its courses arrive from then on.
  const started = Math.max(...writes.map(({ updatedAt }) => updatedAt.getTime()));

  return {
    isWriting: writes.some(({ status }) => status === "pending" || status === "running"),
    startedAt: writes.length > 0 ? new Date(started).toISOString() : null,
  };
}

/**
 * The courses on a company's page, as every place that shows them draws them: a shelf for each kind
 * of customer, each followed by the products they use with enough to learn for a list of its own, and
 * the rest of the first courses together at the end.
 */
export async function getAcademy({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const [courses, writing, rows] = await Promise.all([
    readCourses({ organizationId, which: inLanguage(language) }),
    readWriting({ language, organizationId }),
    prisma.academyShelf.findMany({
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, titles: { select: { title: true }, where: { language } } },
      where: { organizationId },
    }),
  ]);

  const onPage = rows.flatMap(({ id }) => courses.filter(({ shelfId }) => shelfId === id));
  const guides = groupByProduct(onPage.filter(({ kind }) => kind === "howTo"));
  const own = guides.filter((guide) => guide.courses.length >= OWN_LIST_COURSES);

  const firstCourses = guides
    .filter((guide) => !own.includes(guide))
    .flatMap((guide) => guide.courses);

  const shelves = rows
    .map(({ id, titles }) => ({
      courses: onPage.filter(({ kind, shelfId }) => kind === "idea" && shelfId === id),
      guides: own.filter((guide) => guide.courses[0]?.shelfId === id),
      id,
      title: titles[0]?.title ?? null,
    }))
    .filter((shelf) => shelf.courses.length > 0 || shelf.guides.length > 0);

  return {
    /** All of them in the page's order, for a place that groups them another way. */
    courses: [
      ...shelves.flatMap((shelf) => [
        ...shelf.courses,
        ...shelf.guides.flatMap((guide) => guide.courses),
      ]),
      ...firstCourses,
    ],
    firstCourses,
    shelves,
    writing,
  };
}

export type Academy = Awaited<ReturnType<typeof getAcademy>>;

/**
 * The course at an address, in the reader's language, or in the address's own when it has no other.
 * The address in any language finds it, since a printed one opens on every reader's phone. Null once
 * it left the page, or when the company's page is in none of its languages.
 */
export async function getAcademyCourse({
  language,
  organizationId,
  slug,
}: {
  language: string;
  organizationId: string;
  slug: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const named = await prisma.academyCourse.findFirst({
    select: {
      course: {
        select: { organization: { select: { brandSite: { select: { languages: true } } } } },
      },
      courseId: true,
      language: true,
      originalId: true,
    },
    where: { course: { organizationId, slug } },
  });

  if (!named) {
    return null;
  }

  const id = named.originalId ?? named.courseId;
  const offered = named.course.organization?.brandSite?.languages ?? [];

  const versions = await readCourses({
    organizationId,
    which: { OR: [{ courseId: id }, { originalId: id }], language: { in: offered } },
  });

  // A link in a language the company turned off opens the course in one its page still has.
  const instead = offered.includes(named.language) ? [named.language] : offered;

  const course = [language, ...instead]
    .map((wanted) => versions.find((version) => version.language === wanted))
    .find((version) => version !== undefined);

  return course
    ? {
        ...course,
        /** Its address in each language it's written in. */
        slugs: Object.fromEntries(versions.map((version) => [version.language, version.slug])),
      }
    : null;
}
