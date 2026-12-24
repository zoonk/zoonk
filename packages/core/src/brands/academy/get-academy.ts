import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { academyPlanSchema } from "./academy-plan";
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

async function readCourses({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  const rows = await prisma.academyCourse.findMany({
    select: {
      ...PLACE,
      course: { select: { id: true, imageUrl: true, slug: true, title: true } },
      line: true,
      original: { select: PLACE },
      plan: true,
    },
    where: { AND: [LISTED_COURSE, { course: { organizationId }, language }] },
  });

  const placed = rows.flatMap(({ course, line, original, plan: stored, ...own }) => {
    const { askedId, kind, position, product, shelfId, ...place } = original ?? { ...own, course };
    const plan = academyPlanSchema.parse(stored);

    return kind && position !== null && shelfId && product
      ? [
          {
            askedId,
            course,
            image: place.course.imageUrl,
            kind,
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
    .map(({ course, image, kind, line, plan, position, product, shelfId }, index) => ({
      id: course.id,
      imageUrl: image,
      kind,
      lessons: plan.map(({ title }) => title),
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

  const [courses, rows] = await Promise.all([
    readCourses({ language, organizationId }),
    prisma.academyShelf.findMany({
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, titles: { select: { title: true }, where: { language } } },
      where: { organizationId },
    }),
  ]);

  const guides = groupByProduct(courses.filter(({ kind }) => kind === "howTo"));
  const own = guides.filter((guide) => guide.courses.length >= OWN_LIST_COURSES);

  const shelves = rows
    .map(({ id, titles }) => ({
      courses: courses.filter(({ kind, shelfId }) => kind === "idea" && shelfId === id),
      guides: own.filter((guide) => guide.courses[0]?.shelfId === id),
      id,
      title: titles[0]?.title ?? null,
    }))
    .filter((shelf) => shelf.courses.length > 0 || shelf.guides.length > 0);

  return {
    firstCourses: guides.filter((guide) => !own.includes(guide)).flatMap((guide) => guide.courses),
    shelves,
  };
}

export type Academy = Awaited<ReturnType<typeof getAcademy>>;
