import "server-only";
import { type Filter, db } from "@zoonk/db";
import { type AcademyCourse, getAcademy } from "./get-academy";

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
  columns: { hiddenAt: true, kind: true, position: true },
  with: { course: { columns: { imageUrl: true } }, shelf: { columns: { position: true } } },
} as const;

/** What the company took off its page, in the order it was there. */
async function readHidden({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<TeamCourse[]> {
  const hidden = {
    hiddenAt: { isNotNull: true },
    product: { archivedAt: { isNull: true } },
  } satisfies Filter<"academyCourses">;

  const rows = await db.query.academyCourses.findMany({
    columns: { ...PLACE.columns, line: true, originalId: true },
    where: {
      OR: [{ originalId: { isNull: true }, ...hidden }, { original: hidden }],
      course: { archivedAt: { isNull: true }, organizationId },
      language,
    },
    with: {
      ...PLACE.with,
      course: { columns: { id: true, imageUrl: true, slug: true, title: true } },
      original: { ...PLACE },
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
  const rows = await db.query.academyCourses.findMany({
    columns: { courseId: true, originalId: true },
    where: { courseId: { in: courses.map(({ id }) => id) }, originalId: { isNotNull: true } },
  });

  return new Map(rows.map(({ courseId, originalId }) => [courseId, originalId ?? courseId]));
}

/** The page's courses as `getAcademy` draws them, with what its company needs to change them. */
export async function readTeamAcademy(place: {
  language: string;
  organizationId: string;
}): Promise<TeamAcademy> {
  const [academy, hidden] = await Promise.all([getAcademy(place), readHidden(place)]);
  const placeIds = await readPlaceIds(academy.courses);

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
