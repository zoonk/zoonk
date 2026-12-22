import "server-only";
import { prisma } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { siteTag } from "../../cache/tags";
import { type ReleaseNews, listReleaseNews } from "../../library/products/release-news";
import { PUBLIC_ANSWER, PUBLIC_PROBLEM } from "../problems/_utils/answered-problem";

type Place = { language: string; organizationId: string };

const productLinesSchema = z.array(z.object({ line: z.string(), productId: z.string() }));

const NEWS_LIMIT = 50;
const PRODUCTS_LIMIT = 100;
const PROBLEMS_LIMIT = 500;
const USES_LIMIT = 50;

function toRelease({ id, name, releasedAt, releasedMonthOnly }: ReleaseNews) {
  return {
    id,
    isThisYear: releasedAt.getUTCFullYear() === new Date().getUTCFullYear(),
    name,
    releasedMonthOnly,
    releasedOn: releasedAt.toISOString(),
  };
}

/** What a company offers, in its page's order, each with the line its page says in this language. */
export async function listSiteProducts({ language, organizationId }: Place) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const [products, page] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, imageUrl: true, name: true, slug: true },
      take: PRODUCTS_LIMIT,
      where: { archivedAt: null, organizationId },
    }),
    prisma.brandPage.findUnique({
      select: { productLines: true },
      where: { organizationLanguage: { language, organizationId } },
    }),
  ]);

  const lines = productLinesSchema.safeParse(page?.productLines).data ?? [];
  const places = new Map(lines.map(({ productId }, index) => [productId, index]));
  const words = new Map(lines.map(({ line, productId }) => [productId, line]));

  return products
    .map((product) => ({ ...product, line: words.get(product.id) ?? null }))
    .toSorted(
      (first, second) =>
        (places.get(first.id) ?? lines.length) - (places.get(second.id) ?? lines.length),
    );
}

export type SiteProduct = Awaited<ReturnType<typeof listSiteProducts>>[number];

const ANSWER_SELECT = {
  course: {
    select: {
      courseChapters: {
        select: { chapter: { select: { _count: { select: { lessons: true } } } } },
      },
    },
  },
  createdAt: true,
  id: true,
  title: true,
} as const;

/** Null until the answer's lessons are named. */
function countLessons(
  course: { courseChapters: { chapter: { _count: { lessons: number } } }[] } | null,
): number | null {
  const lessons = course?.courseChapters.reduce(
    (total, { chapter }) => total + chapter._count.lessons,
    0,
  );

  return lessons || null;
}

/** One product: what people learn to do with it, and what's new in it. */
export async function getSiteProduct({
  language,
  organizationId,
  productSlug,
}: Place & { productSlug: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const product = await prisma.product.findUnique({
    select: {
      brandProblems: {
        orderBy: [{ position: "asc" }, { problem: { createdAt: "asc" } }],
        select: { problem: { select: ANSWER_SELECT } },
        take: USES_LIMIT,
        where: { problem: { ...PUBLIC_PROBLEM, language, organizationId } },
      },
      id: true,
      imageUrl: true,
      name: true,
      slug: true,
    },
    where: { archivedAt: null, organizationSlug: { organizationId, slug: productSlug } },
  });

  if (!product) {
    return null;
  }

  const releases = await listReleaseNews({
    now: new Date(),
    product: { id: product.id },
    take: NEWS_LIMIT,
  });

  return {
    id: product.id,
    imageUrl: product.imageUrl,
    name: product.name,
    releases: releases.map((release) => toRelease(release)),
    slug: product.slug,
    uses: product.brandProblems.map(({ problem }) => ({
      id: problem.id,
      lessons: countLessons(problem.course),
      title: problem.title,
    })),
  };
}

/** What a company says it can teach. */
async function listSiteProblems({ language, organizationId }: Place) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  return prisma.brandProblem.findMany({
    orderBy: [{ starterPosition: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
    select: { id: true, title: true },
    take: PROBLEMS_LIMIT,
    where: { ...PUBLIC_PROBLEM, language, organizationId },
  });
}

/** A company's releases, the newest first. */
export async function listSiteNews({ organizationId }: Pick<Place, "organizationId">) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const releases = await listReleaseNews({
    now: new Date(),
    product: { organizationId },
    take: NEWS_LIMIT,
  });

  return releases.map((release) => {
    const { imageUrl, name, slug } = release.product;
    return { ...toRelease(release), product: { imageUrl, name, slug } };
  });
}

export type SiteProductPage = NonNullable<Awaited<ReturnType<typeof getSiteProduct>>>;

const SEARCH_LIMIT = 5;

/** What a company makes, what people learn to do with it, and its written lessons, by name. */
export async function searchSite({ language, organizationId, query }: Place & { query: string }) {
  const words = normalizeString(query);

  if (!words) {
    return { lessons: [], problems: [], products: [] };
  }

  const [products, problems, lessons] = await Promise.all([
    listSiteProducts({ language, organizationId }),
    listSiteProblems({ language, organizationId }),
    prisma.lesson.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, title: true },
      take: SEARCH_LIMIT,
      where: {
        contentStatus: "completed",
        homeChapter: { homeCourse: { ...PUBLIC_ANSWER, archivedAt: null } },
        language,
        normalizedTitle: { contains: escapeLike(words) },
        organizationId,
        visibility: "public",
      },
    }),
  ]);

  const matches = <Row>(rows: readonly Row[], name: (row: Row) => string) =>
    rows.filter((row) => normalizeString(name(row)).includes(words)).slice(0, SEARCH_LIMIT);

  return {
    lessons,
    problems: matches(problems, (problem) => problem.title),
    products: matches(products, (product) => `${product.name} ${product.line ?? ""}`),
  };
}

export type SiteSearchResults = Awaited<ReturnType<typeof searchSite>>;
