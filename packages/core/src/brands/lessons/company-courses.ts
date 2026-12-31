import "server-only";
import { type Filter, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { siteTag } from "../../cache/tags";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { pictureAreaSchema } from "../../library/steps/contract/product-screen-schemas";
import { HIDDEN_COURSE, LISTED_COURSE } from "../academy/listed-course";
import { PRODUCT_ORDER } from "../products/product-order";
import { toLessonAddresses } from "./_utils/lesson-addresses";
import { type CompanyCourse, type CoverPicture } from "./company-course";
import { getIconLine } from "./cover-icon";

const PLACE = {
  columns: { courseId: true, icon: true, kind: true, position: true },
  with: {
    course: { columns: { brandTopicId: true } },
    product: { columns: { id: true, name: true, slug: true } },
  },
} as const;

const FIRST_PICTURE = {
  columns: { content: true },
  limit: 1,
  orderBy: { position: "asc" },
  where: { ...CURRENT_STEPS, mediaAsset: { kind: "image" } },
  with: { mediaAsset: { columns: { height: true, url: true, width: true } } },
} as const;

const WRITTEN_LESSONS = {
  columns: {},
  orderBy: { position: "asc" },
  where: { lesson: { contentStatus: "completed" } },
  with: {
    lesson: { columns: { id: true, slug: true, title: true }, with: { steps: FIRST_PICTURE } },
  },
} as const;

const framedSchema = z.object({ frame: pictureAreaSchema.optional() });

type PictureStep = {
  content: unknown;
  mediaAsset: Pick<CoverPicture, "height" | "url" | "width"> | null;
};

function toCoverPicture(step: PictureStep | undefined): CoverPicture | null {
  return step?.mediaAsset
    ? { ...step.mediaAsset, frame: framedSchema.safeParse(step.content).data?.frame ?? null }
    : null;
}

async function readVersions({
  organizationId,
  which,
}: {
  organizationId: string;
  which: Filter<"academyCourses">;
}) {
  const rows = await db.query.academyCourses.findMany({
    columns: { ...PLACE.columns, language: true },
    where: { AND: [which, { course: { organizationId } }] },
    with: {
      course: {
        columns: { brandTopicId: true, description: true, id: true, slug: true, title: true },
        with: {
          courseChapters: {
            columns: {},
            orderBy: { position: "asc" },
            with: {
              chapter: { columns: { id: true, title: true }, with: { lessons: WRITTEN_LESSONS } },
            },
          },
        },
      },
      original: PLACE,
      product: PLACE.with.product,
    },
  });

  return rows.flatMap(({ course, language, original, ...own }) => {
    const { courseId, icon, kind, position, product, ...place } = original ?? { ...own, course };
    const chapters = course.courseChapters.map(({ chapter }) => chapter);
    const lessons = chapters.flatMap((chapter) => chapter.lessons.map(({ lesson }) => lesson));
    const addresses = toLessonAddresses(lessons);

    const pictures = new Map(
      lessons.map(({ id, steps }) => [id, toCoverPicture(steps[0])] as const),
    );

    const firstPicture = [...pictures.values()].find((picture) => picture !== null) ?? null;
    const line = getIconLine(icon);

    return kind && position !== null && product && lessons.length > 0
      ? [
          {
            course: {
              chapters: chapters
                .filter((chapter) => chapter.lessons.length > 0)
                .map((chapter) => ({
                  id: chapter.id,
                  lessons: chapter.lessons.map(({ lesson: { id, title } }) => ({
                    id,
                    slug: addresses.get(id) ?? id,
                    title,
                  })),
                  title: chapter.title,
                })),
              cover: { icon: line, picture: line ? null : firstPicture },
              id: course.id,
              kind,
              language,
              line:
                lessons.length > 1 && course.description !== course.title
                  ? course.description
                  : null,
              product,
              slug: course.slug,
              title: course.title,
              topicId: place.course.brandTopicId,
            } satisfies CompanyCourse,
            iconName: icon,
            isOriginal: original === null,
            pictures,
            placeId: courseId,
            position,
          },
        ]
      : [];
  });
}

type Version = Awaited<ReturnType<typeof readVersions>>[number];

function pickVersion({
  language,
  offered,
  versions,
}: {
  language: string;
  offered: readonly string[];
  versions: readonly Version[];
}): Version | undefined {
  const open = versions.filter(({ course }) => offered.includes(course.language));

  return (
    open.find(({ course }) => course.language === language) ??
    open.find(({ isOriginal }) => isOriginal) ??
    open[0]
  );
}

async function readPage(organizationId: string) {
  const [site, products] = await Promise.all([
    db.query.brandSites.findFirst({ columns: { languages: true }, where: { organizationId } }),
    db.query.products.findMany({
      columns: { id: true },
      orderBy: PRODUCT_ORDER,
      where: { archivedAt: { isNull: true }, organizationId },
    }),
  ]);

  return { offered: site?.languages ?? [], products: products.map(({ id }) => id) };
}

export type PlacedCourse = CompanyCourse & {
  /** Null while its own picture stands beside its title. */
  iconName: string | null;
  /** The first one someone sees in each lesson, which may not be a cover. */
  pictures: ReadonlyMap<string, CoverPicture | null>;
  /** The course its place goes by: the one in the page's main language. */
  placeId: string;
};

/**
 * Courses in the page's order, product by product. One the reader's language doesn't have shows in
 * one it does.
 */
async function readPlaced({
  language,
  organizationId,
  which,
}: {
  language: string;
  organizationId: string;
  which: Filter<"academyCourses">;
}): Promise<PlacedCourse[]> {
  const [{ offered, products }, versions] = await Promise.all([
    readPage(organizationId),
    readVersions({ organizationId, which }),
  ]);

  const shown = [...Map.groupBy(versions, ({ placeId }) => placeId).values()].flatMap(
    (group) => pickVersion({ language, offered, versions: group }) ?? [],
  );

  // Two can share a position until someone moves one, so they stand as `setCourses` reads them.
  const placed = shown.toSorted(
    (one, other) =>
      products.indexOf(one.course.product.id) - products.indexOf(other.course.product.id) ||
      one.position - other.position ||
      (one.placeId < other.placeId ? -1 : 1),
  );

  return placed.map(({ course, iconName, pictures, placeId }) => ({
    ...course,
    iconName,
    pictures,
    placeId,
  }));
}

type Page = { language: string; organizationId: string };

export async function listCompanyCourses(page: Page): Promise<CompanyCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(page.organizationId));

  const placed = await readPlaced({ ...page, which: LISTED_COURSE });

  return placed.map(
    ({ iconName: _icon, pictures: _pictures, placeId: _placeId, ...course }) => course,
  );
}

export async function listPlacedCourses(
  page: Page,
): Promise<{ hidden: PlacedCourse[]; listed: PlacedCourse[] }> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(page.organizationId));

  const [listed, hidden] = await Promise.all([
    readPlaced({ ...page, which: LISTED_COURSE }),
    readPlaced({ ...page, which: HIDDEN_COURSE }),
  ]);

  return { hidden, listed };
}

/**
 * The course at an address, which finds it in any language, since a printed one opens on every
 * reader's phone. Null once it left the page. `versions` has it in each language of the page.
 */
export async function findCompanyCourse({
  language,
  organizationId,
  slug,
}: {
  language: string;
  organizationId: string;
  slug: string;
}): Promise<{ course: CompanyCourse; versions: CompanyCourse[] } | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const named = await db.query.academyCourses.findFirst({
    columns: { courseId: true, originalId: true },
    where: { course: { organizationId, slug } },
  });

  if (!named) {
    return null;
  }

  const id = named.originalId ?? named.courseId;

  const [{ offered }, versions] = await Promise.all([
    readPage(organizationId),
    readVersions({
      organizationId,
      which: { AND: [LISTED_COURSE, { OR: [{ courseId: id }, { originalId: id }] }] },
    }),
  ]);

  const shown = pickVersion({ language, offered, versions });

  return shown
    ? {
        course: shown.course,
        versions: versions.flatMap(({ course }) =>
          offered.includes(course.language) ? [course] : [],
        ),
      }
    : null;
}
