import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { libraryRowsFor } from "../../../library/_utils/library-visibility";
import { listProductPageIds } from "../../../library/products/product-pages";
import { type SourceTopic, toSourceTitle } from "../../../library/sources/source-contract";
import { DOCUMENT_USES, type DocumentUse } from "../../documents/contract";

/** What a writer can read at all, when nothing picked its pages. */
const MAX_SOURCES = 60;
/** A company's biggest document, and then some. */
const MAX_NAMES = 2000;

/** An official notice or a table is never about how to use what a company sells. */
const COMPANY_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

/** Which of a company's pages may be read, and what they help with. */
export type CompanyReading = {
  organizationId: string;
  productIds: readonly string[];
  /** The documents it reads, by who the company said they're for. */
  uses: readonly DocumentUse[];
};

/** The course it's read for: once pages were picked for it, only those are. */
export type CourseReading = CompanyReading & { courseId: string | null };

/**
 * A company's pages for these uses, its products' own among what helps customers. Without `team`
 * every one is public, so what's written from them may be too. Everything that lists, picks or reads
 * a company's pages goes through here.
 */
async function whereReadable({ organizationId, uses }: CompanyReading) {
  const productPages = uses.includes("product") ? await listProductPageIds({ organizationId }) : [];

  const inDocuments = {
    brandDocuments: {
      some: {
        document: { OR: uses.map((use) => DOCUMENT_USES[use]), archivedAt: null, organizationId },
      },
    },
  };

  const aboutCompany = [
    { structure: { equals: DbNull } },
    ...COMPANY_TOPICS.map((topic) => ({ structure: { equals: topic, path: ["topic"] } })),
  ];

  return {
    AND: [
      { OR: [{ id: { in: productPages } }, inDocuments] },
      { OR: aboutCompany },
      libraryRowsFor({ ownerId: null, teamId: uses.includes("team") ? organizationId : null }),
    ],
    extractedText: { not: null },
    replacedById: null,
  };
}

/** Every page there is to pick from, by name. */
export async function listCompanyPageNames(reading: CompanyReading) {
  const sources = await prisma.source.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, structure: true, title: true, url: true },
    take: MAX_NAMES,
    where: await whereReadable(reading),
  });

  return sources.map(({ id, structure, title, url }) => ({
    id,
    title: toSourceTitle({ structure, title }),
    url,
  }));
}

/** The course's picked pages, the most useful first, or the company's first ones when it has none. */
export async function loadCompanySources({ courseId, ...reading }: CourseReading) {
  const { organizationId, productIds } = reading;
  const where = await whereReadable(reading);

  const picks = courseId
    ? await prisma.chapterSource.findMany({
        orderBy: { position: "asc" },
        where: { chapter: { homeCourseId: courseId }, source: where },
      })
    : [];

  const pickedIds = picks.map((pick) => pick.sourceId);

  const first =
    picks.length === 0 && productIds.length > 0
      ? await listProductPageIds({ id: { in: [...productIds] }, organizationId })
      : pickedIds;

  const sources = await prisma.source.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      contentHash: true,
      extractedText: true,
      id: true,
      mimeType: true,
      structure: true,
      title: true,
    },
    take: MAX_SOURCES,
    where: pickedIds.length > 0 ? { AND: [where, { id: { in: pickedIds } }] } : where,
  });

  const places = new Map(first.map((id, index) => [id, index]));
  const placeOf = ({ id }: { id: string }) => places.get(id) ?? first.length;

  return sources
    .toSorted((one, other) => placeOf(one) - placeOf(other))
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
