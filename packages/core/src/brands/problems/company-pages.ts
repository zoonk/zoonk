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
import { DOCUMENT_USES, type DocumentUse } from "../documents/contract";
import { CULTURE_DOCUMENT } from "./_utils/asked";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { getAnswerChapterKey } from "./answer-chapter";
import { type AnswerTarget } from "./brand-request-contract";

const MAX_COMPANY_SOURCES = 60;
const MAX_ANSWER_CHARACTERS = 20_000;

/** An official notice or a table is never about how to use what a company sells. */
const COMPANY_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

/** Which of a company's pages may be read, and what they help with. */
export type CompanyReading = {
  organizationId: string;
  productIds: readonly string[];
  /** The documents it reads, by who the company said they're for. */
  uses: readonly PublicUse[];
};

type PublicUse = Exclude<DocumentUse, "team">;

/**
 * The pages a company publishes for these uses, its products' own among what helps customers, those
 * of `productIds` first. Never a team's documents or anyone's upload, so whatever is written from
 * them may be public.
 */
async function loadPublicSources({ organizationId, productIds, uses }: CompanyReading) {
  const [helping, all] = await Promise.all([
    productIds.length > 0
      ? listProductPageIds({ id: { in: [...productIds] }, organizationId })
      : [],
    uses.includes("product") ? listProductPageIds({ organizationId }) : [],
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
                some: {
                  document: {
                    OR: uses.map((use) => DOCUMENT_USES[use]),
                    archivedAt: null,
                    organizationId,
                  },
                },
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
  query,
  ...reading
}: CompanyReading & { maxCharacters: number; query: string }): Promise<MaterialPage[]> {
  const sources = await loadPublicSources(reading);
  return selectSourcePages({ maxCharacters, minShared: 0, pages: toMaterialPages(sources), query });
}

export async function loadAnswerPages(input: {
  organizationId: string;
  productIds: readonly string[];
  query: string;
}): Promise<string> {
  const pages = await selectCompanyPages({
    ...input,
    maxCharacters: MAX_ANSWER_CHARACTERS,
    uses: ["product"],
  });

  return pages.length > 0 ? formatMaterialPages(pages) : "";
}

const MAX_CULTURE_CHARACTERS = 20_000;
const MAX_POSTING_CHARACTERS = 12_000;

/** Answers with no problem behind them: how the company works, and a job, which is done that way. */
const COMPANY_ANSWERS = [
  { kind: "culture", uses: ["culture"] },
  { kind: "opening", uses: ["culture", "product"] },
] as const satisfies readonly { kind: AnswerTarget["kind"]; uses: readonly PublicUse[] }[];

/** What the company published about how it works, and nothing about its products. */
export async function loadCulturePages(organizationId: string): Promise<string> {
  const sources = await prisma.source.findMany({
    orderBy: { createdAt: "asc" },
    take: MAX_COMPANY_SOURCES,
    where: {
      brandDocuments: { some: { document: { ...CULTURE_DOCUMENT, organizationId } } },
      extractedText: { not: null },
      replacedById: null,
      visibility: "public",
    },
  });

  return sources
    .map((source) => `# ${source.title}\n${source.extractedText ?? ""}`)
    .join("\n\n")
    .slice(0, MAX_CULTURE_CHARACTERS);
}

/** What a job's writer reads: the posting's own text and everything the company makes. */
export async function loadOpeningMaterial(openingId: string) {
  const opening = await prisma.brandOpening.findUniqueOrThrow({
    include: { organization: true, source: { select: { extractedText: true } } },
    where: { id: openingId },
  });

  const { organizationId, title } = opening;

  const products = await prisma.product.findMany({
    orderBy: { createdAt: "asc" },
    where: { archivedAt: null, organizationId },
  });

  const posting = (opening.source?.extractedText ?? title).slice(0, MAX_POSTING_CHARACTERS);

  return {
    company: opening.organization.name,
    pages: await loadAnswerPages({
      organizationId,
      productIds: products.map((product) => product.id),
      query: `${title} ${posting}`,
    }),
    posting,
    products: products.map(({ description, name }) => ({ line: description, name })),
    title,
  };
}

/** What the company a course answers for lets it read; null for any other course. */
export async function findAnsweringCompany(courseId: string): Promise<CompanyReading | null> {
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
      uses: ["product"],
    };
  }

  // Only a course the company owns, written as one of its own answers, reads its pages.
  const answer = await prisma.chapter.findFirst({
    select: { homeCourse: { select: { organizationId: true } }, identityKey: true },
    where: {
      OR: COMPANY_ANSWERS.map(({ kind }) => ({
        identityKey: { startsWith: getAnswerChapterKey({ id: "", kind, language: "" }) },
      })),
      homeCourseId: courseId,
      organizationId: { not: null },
    },
  });

  const written = COMPANY_ANSWERS.find(({ kind }) =>
    answer?.identityKey.startsWith(getAnswerChapterKey({ id: "", kind, language: "" })),
  );

  if (written && answer?.homeCourse?.organizationId) {
    return { organizationId: answer.homeCourse.organizationId, productIds: [], uses: written.uses };
  }

  // A plan that's one person's alone has no problem; its goal still names the company.
  const goal = await prisma.goal.findFirst({
    select: { onboardingDraft: { select: { understanding: true } }, organizationId: true },
    where: {
      organizationId: { not: null },
      primaryCourse: { visibility: "private" },
      primaryCourseId: courseId,
    },
  });

  const understood = readBrandUnderstanding(goal?.onboardingDraft?.understanding);
  const products = understood?.status === "helps" ? understood.products : [];

  return goal?.organizationId
    ? {
        organizationId: goal.organizationId,
        productIds: products.map((product) => product.productId),
        uses: ["product"],
      }
    : null;
}
