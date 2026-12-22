import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { listProductPageIds } from "../../library/products/product-pages";
import {
  type MaterialPage,
  formatMaterialPages,
  selectSourcePages,
  toMaterialPages,
} from "../../library/sources/material-pages";
import { type SourceTopic, toSourceTitle } from "../../library/sources/source-contract";

const MAX_COMPANY_SOURCES = 60;
const MAX_ANSWER_CHARACTERS = 20_000;

/** An official notice or a table is never about how to use what a company sells. */
const COMPANY_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

/**
 * The pages a company publishes, its Docs and its products' own, those of `productIds` first. Never
 * a team's documents or anyone's upload, so whatever is written from them may be public.
 */
async function loadPublicSources({
  organizationId,
  productIds,
}: {
  organizationId: string;
  productIds: readonly string[];
}) {
  const [helping, all] = await Promise.all([
    productIds.length > 0
      ? listProductPageIds({ id: { in: [...productIds] }, organizationId })
      : [],
    listProductPageIds({ organizationId }),
  ]);

  const sources = await prisma.source.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      contentHash: true,
      extractedText: true,
      id: true,
      mimeType: true,
      structure: true,
      title: true,
    },
    take: MAX_COMPANY_SOURCES,
    where: {
      AND: [
        {
          OR: [
            { id: { in: all } },
            {
              brandDocuments: {
                some: { document: { archivedAt: null, audience: "public", organizationId } },
              },
            },
          ],
        },
        {
          OR: [
            { structure: { equals: DbNull } },
            ...COMPANY_TOPICS.map((topic) => ({ structure: { equals: topic, path: ["topic"] } })),
          ],
        },
      ],
      extractedText: { not: null },
      replacedById: null,
      visibility: "public",
    },
  });

  const first = new Set(helping);

  return sources
    .toSorted((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)))
    .flatMap(({ extractedText, structure, ...source }) =>
      extractedText
        ? [
            {
              ...source,
              text: extractedText,
              title: toSourceTitle({ structure, title: source.title }),
            },
          ]
        : [],
    );
}

/**
 * The parts of a company's pages most about `query` that fit, whatever words they share, since the
 * pages are often in another language than the lesson.
 */
export async function selectCompanyPages({
  maxCharacters,
  organizationId,
  productIds,
  query,
}: {
  maxCharacters: number;
  organizationId: string;
  productIds: readonly string[];
  query: string;
}): Promise<MaterialPage[]> {
  const sources = await loadPublicSources({ organizationId, productIds });
  return selectSourcePages({ maxCharacters, minShared: 0, pages: toMaterialPages(sources), query });
}

export async function loadAnswerPages(input: {
  organizationId: string;
  productIds: readonly string[];
  query: string;
}): Promise<string> {
  const pages = await selectCompanyPages({ ...input, maxCharacters: MAX_ANSWER_CHARACTERS });
  return pages.length > 0 ? formatMaterialPages(pages) : "";
}

/** The company whose problem or person a course answers, and what helps; null for any other course. */
export async function findAnsweringCompany(
  courseId: string,
): Promise<{ organizationId: string; productIds: string[] } | null> {
  const problem = await prisma.brandProblem.findFirst({
    select: {
      organizationId: true,
      products: { orderBy: { position: "asc" }, select: { productId: true } },
    },
    where: { courseId },
  });

  if (problem) {
    return {
      organizationId: problem.organizationId,
      productIds: problem.products.map((product) => product.productId),
    };
  }

  // A plan that's one person's alone has no problem; its goal still names the company.
  const goal = await prisma.goal.findFirst({
    select: { organizationId: true },
    where: {
      organizationId: { not: null },
      primaryCourse: { visibility: "private" },
      primaryCourseId: courseId,
    },
  });

  return goal?.organizationId ? { organizationId: goal.organizationId, productIds: [] } : null;
}
