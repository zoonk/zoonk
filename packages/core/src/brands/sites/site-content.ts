import "server-only";
import { and, likePattern, prisma, related } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type ReleaseNews, listReleaseNews } from "../../library/products/release-news";
import { isPublicAnswer, isPublicProblem } from "../problems/_utils/answered-problem";
import { listCompanyProducts } from "../products/list-company-products";

type Place = { language: string; organizationId: string };

const NEWS_LIMIT = 50;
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

  const products = await listCompanyProducts({ language, organizationId });
  return products.map(({ description: _description, ...product }) => product);
}

export type SiteProduct = Awaited<ReturnType<typeof listSiteProducts>>[number];

const answeredProblem = prisma.orm.public.BrandProblem.fragment((problem) =>
  problem
    .select("createdAt", "id", "title")
    .include("course", (course) =>
      course
        .select("id")
        .include("courseChapters", (places) =>
          places
            .select("chapterId")
            .include("chapter", (chapter) =>
              chapter.select("id").include("lessons", (lessons) => lessons.count()),
            ),
        ),
    ),
);

/** Null until the answer's lessons are named. */
function countLessons(
  course: { courseChapters: { chapter: { lessons: number } | null }[] } | null,
): number | null {
  const lessons = course?.courseChapters.reduce(
    (total, { chapter }) => total + related(chapter).lessons,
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

  const product = await prisma.orm.public.Product.where({
    archivedAt: null,
    organizationId,
    slug: productSlug,
  })
    .select("id", "imageUrl", "name", "slug")
    .include("brandProblems", (solved) =>
      solved
        .where((row) =>
          row.problem.some((problem, tools) =>
            and(
              isPublicProblem(problem, tools),
              problem.language.eq(language),
              problem.organizationId.eq(organizationId),
            ),
          ),
        )
        .orderBy([(row) => row.position.asc(), (row) => row.problem.createdAt.asc()])
        .limit(USES_LIMIT)
        .select("problemId")
        .include("problem", (problem) => problem.with(answeredProblem)),
    )
    .first();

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
    uses: product.brandProblems
      .map((row) => related(row.problem))
      .map((problem) => ({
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

  return prisma.orm.public.BrandProblem.where({ language, organizationId })
    .where(isPublicProblem)
    .orderBy([
      (brandProblem) => brandProblem.starterPosition.asc({ nulls: "last" }),
      (brandProblem) => brandProblem.createdAt.asc(),
    ])
    .limit(PROBLEMS_LIMIT)
    .select("id", "title")
    .all();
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
    prisma.orm.public.Lesson.where({
      contentStatus: "completed",
      language,
      organizationId,
      visibility: "public",
    })
      .where((lesson) =>
        and(
          lesson.homeChapter.some((chapter) =>
            chapter.homeCourse.some((course, tools) =>
              and(isPublicAnswer(course, tools), course.archivedAt.isNull()),
            ),
          ),
          lesson.normalizedTitle.like(likePattern.contains(words)),
        ),
      )
      .orderBy([(lesson) => lesson.createdAt.desc(), (lesson) => lesson.id.desc()])
      .limit(SEARCH_LIMIT)
      .select("id", "title")
      .all(),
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
