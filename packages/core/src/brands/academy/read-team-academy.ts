import "server-only";
import { prisma } from "@zoonk/db";
import { type Academy, type AcademyCourse, getAcademy } from "./get-academy";

export type TeamCourse = Pick<
  AcademyCourse,
  "id" | "imageUrl" | "kind" | "line" | "slug" | "title"
> & {
  /** What hiding, showing and ordering it name: the course in the page's main language. */
  placeId: string;
};

/** Courses that trade places with each other: one group's, or one product's how-to list in it. */
export type CourseList = {
  courses: TeamCourse[];
  product: AcademyCourse["product"];
  shelfId: string;
};

export type TeamAcademy = {
  firstCourses: CourseList[];
  hidden: TeamCourse[];
  shelves: {
    courses: CourseList[];
    guides: { lists: CourseList[]; product: AcademyCourse["product"] }[];
    id: string;
    title: string | null;
  }[];
};

const PLACE = {
  course: { select: { imageUrl: true } },
  hiddenAt: true,
  kind: true,
  position: true,
  shelf: { select: { position: true } },
} as const;

/** What the company took off its page, in the order it was there. */
async function readHidden({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<TeamCourse[]> {
  const hidden = { hiddenAt: { not: null }, product: { archivedAt: null } };

  const rows = await prisma.academyCourse.findMany({
    select: {
      ...PLACE,
      course: { select: { id: true, imageUrl: true, slug: true, title: true } },
      line: true,
      original: { select: PLACE },
      originalId: true,
    },
    where: {
      OR: [{ originalId: null, ...hidden }, { original: hidden }],
      course: { archivedAt: null, organizationId },
      language,
    },
  });

  return rows
    .flatMap(({ course: { id, imageUrl, slug, title }, line, original, originalId, ...own }) => {
      const { course, kind, position, shelf } = original ?? { ...own, course: { imageUrl } };

      return kind
        ? [
            {
              course: {
                id,
                imageUrl: course.imageUrl,
                kind,
                line,
                placeId: originalId ?? id,
                slug,
                title,
              },
              order: [shelf?.position ?? 0, position ?? 0] as const,
            },
          ]
        : [];
    })
    .toSorted(
      ({ order: [shelf, place] }, { order: [otherShelf, otherPlace] }) =>
        shelf - otherShelf || place - otherPlace,
    )
    .map(({ course }) => course);
}

async function readPlaceIds(courses: readonly AcademyCourse[]): Promise<Map<string, string>> {
  const rows = await prisma.academyCourse.findMany({
    select: { courseId: true, originalId: true },
    where: { courseId: { in: courses.map(({ id }) => id) }, originalId: { not: null } },
  });

  return new Map(rows.map(({ courseId, originalId }) => [courseId, originalId ?? courseId]));
}

function listCourses({ firstCourses, shelves }: Academy): AcademyCourse[] {
  return [
    ...shelves.flatMap(({ courses, guides }) => [
      ...courses,
      ...guides.flatMap((guide) => guide.courses),
    ]),
    ...firstCourses,
  ];
}

/** The page's courses as `getAcademy` draws them, with what its company needs to change them. */
export async function readTeamAcademy(place: {
  language: string;
  organizationId: string;
}): Promise<TeamAcademy> {
  const [academy, hidden] = await Promise.all([getAcademy(place), readHidden(place)]);
  const placeIds = await readPlaceIds(listCourses(academy));

  const toLists = (courses: readonly AcademyCourse[]): CourseList[] =>
    Map.groupBy(courses, ({ kind, product, shelfId }) =>
      kind === "idea" ? shelfId : `${shelfId}:${product.id}`,
    )
      .values()
      .toArray()
      .flatMap((group) => {
        const [first] = group;

        return first
          ? [
              {
                courses: group.map(({ id, imageUrl, kind, line, slug, title }) => ({
                  id,
                  imageUrl,
                  kind,
                  line,
                  placeId: placeIds.get(id) ?? id,
                  slug,
                  title,
                })),
                product: first.product,
                shelfId: first.shelfId,
              },
            ]
          : [];
      });

  return {
    firstCourses: toLists(academy.firstCourses),
    hidden,
    shelves: academy.shelves.map(({ courses, guides, id, title }) => ({
      courses: toLists(courses),
      guides: guides.map((guide) => ({ lists: toLists(guide.courses), product: guide.product })),
      id,
      title,
    })),
  };
}
