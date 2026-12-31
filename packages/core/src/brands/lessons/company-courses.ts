import "server-only";
import { type Filter, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { siteTag } from "../../cache/tags";
import { toLessonIcon } from "../../library/icons/to-lesson-icon";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { pictureAreaSchema } from "../../library/steps/contract/product-screen-schemas";
import { HIDDEN_COURSE, LISTED_COURSE } from "../academy/listed-course";
import { readScreenTexts } from "../changes/_utils/screen-lines";
import { PRODUCT_ORDER } from "../products/product-order";
import { type CompanyCourse, type CoverPicture } from "./company-course";

const SECONDS_PER_SCREEN = 12;
const SECONDS_PER_MINUTE = 60;

const PLACE = {
  columns: { courseId: true, kind: true, position: true },
  with: {
    course: { columns: { brandTopicId: true } },
    icon: { columns: { name: true, smallUrl: true, url: true } },
    product: { columns: { id: true, name: true, slug: true } },
  },
} as const;

const LESSONS = {
  columns: {},
  orderBy: { position: "asc" },
  where: { lesson: { contentStatus: "completed" } },
  with: {
    lesson: {
      columns: { id: true, title: true },
      with: {
        steps: {
          columns: { content: true },
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
          with: { mediaAsset: { columns: { height: true, kind: true, url: true, width: true } } },
        },
      },
    },
  },
} as const;

const framedSchema = z.object({ frame: pictureAreaSchema.optional() });

type Screen = {
  content: unknown;
  mediaAsset: { height: number | null; kind: string; url: string; width: number | null } | null;
};

function findPicture(screens: readonly Screen[]): CoverPicture | null {
  const [picture] = screens.flatMap(({ content, mediaAsset }) => {
    if (mediaAsset?.kind !== "image") {
      return [];
    }

    const { height, url, width } = mediaAsset;
    return [{ frame: framedSchema.safeParse(content).data?.frame ?? null, height, url, width }];
  });

  return picture ?? null;
}

const countMinutes = (screens: readonly Screen[]) =>
  Math.max(1, Math.round((screens.length * SECONDS_PER_SCREEN) / SECONDS_PER_MINUTE));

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
        columns: { brandTopicId: true, id: true, slug: true, title: true },
        with: {
          courseChapters: {
            columns: {},
            orderBy: { position: "asc" },
            with: { chapter: { columns: {}, with: { lessons: LESSONS } } },
          },
        },
      },
      icon: PLACE.with.icon,
      original: PLACE,
      product: PLACE.with.product,
    },
  });

  return rows.flatMap(({ course, language, original, ...own }) => {
    const { courseId, icon, kind, position, product, ...place } = original ?? { ...own, course };

    const lessons = course.courseChapters.flatMap(({ chapter }) =>
      chapter.lessons.map(({ lesson }) => lesson),
    );

    const screens = lessons.flatMap(({ steps }) => steps);
    const firstPicture = findPicture(screens);
    const drawing = icon && toLessonIcon(icon);

    return kind && position !== null && product && screens.length > 0
      ? [
          {
            course: {
              cover: { drawing, picture: drawing ? null : firstPicture },
              id: course.id,
              kind,
              language,
              lessons: lessons.map(({ id, title }) => ({ id, title })),
              minutes: countMinutes(screens),
              product,
              slug: course.slug,
              title: course.title,
              topicId: place.course.brandTopicId,
              words: screens.flatMap(({ content }) => readScreenTexts(content)).join("\n"),
            } satisfies CompanyCourse,
            drawingName: icon?.name ?? null,
            firstPicture,
            isOriginal: original === null,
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
  drawingName: string | null;
  /** The first one someone sees in it, which may not be its cover. */
  firstPicture: CoverPicture | null;
  /** The course its place goes by: the one in the page's main language. */
  placeId: string;
};

/**
 * Courses in the page's order: product by product, why it's worth it before how to use it. One the
 * reader's language doesn't have shows in one it does.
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
      Number(one.course.kind === "howTo") - Number(other.course.kind === "howTo") ||
      one.position - other.position ||
      (one.placeId < other.placeId ? -1 : 1),
  );

  return placed.map(({ course, drawingName, firstPicture, placeId }) => ({
    ...course,
    drawingName,
    firstPicture,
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
    ({ drawingName: _drawing, firstPicture: _picture, placeId: _placeId, ...course }) => course,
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
 * reader's phone. Null once it left the page. `slugs` has its address in each language of the page.
 */
export async function findCompanyCourse({
  language,
  organizationId,
  slug,
}: {
  language: string;
  organizationId: string;
  slug: string;
}): Promise<{ course: CompanyCourse; slugs: Record<string, string> } | null> {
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
        slugs: Object.fromEntries(
          versions
            .filter(({ course }) => offered.includes(course.language))
            .map(({ course }) => [course.language, course.slug]),
        ),
      }
    : null;
}
