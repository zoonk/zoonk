import "server-only";
import { DbNull, type SourceWhereInput, prisma } from "@zoonk/db";
import { libraryRowsFor } from "../../../library/_utils/library-visibility";
import { listProductPageIds } from "../../../library/products/product-pages";
import { type SourceTopic, toSourceTitle } from "../../../library/sources/source-contract";
import { DOCUMENT_USES, type DocumentUse } from "../../documents/contract";
import { sourceKey } from "../../pages/generation";

/** What a writer can read at all, of files and again of web pages. */
const MAX_SOURCES = 60;
/** About what the writers of ten short lessons read. A company with no more needs no picking. */
export const MAX_PICKED_PAGES = 12;
/** A company's biggest document, and then some. */
const MAX_NAMES = 2000;

/** An official notice or a table is never about how to use what a company sells. */
const COMPANY_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

const FILE = { kind: "upload" } as const satisfies SourceWhereInput;
const NOT_A_FILE = { kind: { not: "upload" } } as const satisfies SourceWhereInput;

const READ_COLUMNS = {
  contentHash: true,
  extractedText: true,
  id: true,
  mimeType: true,
  structure: true,
  title: true,
} as const;

/** Which of a company's pages may be read, and what they help with. */
export type CompanyReading = {
  organizationId: string;
  productIds: readonly string[];
  /** The documents it reads, by who the company said they're for. */
  uses: readonly DocumentUse[];
};

/** The course it's read for: once pages were picked for it, only those are. */
export type CourseReading = CompanyReading & {
  courseId: string | null;
  /**
   * Nothing is read but what somebody picked for this course, files too, so a pay table is never quoted in a course
   * on refunds. With no picks it reads nothing.
   */
  pickedOnly?: boolean;
};

/**
 * A company's pages for these uses, its products' own among what helps customers. Without `team`
 * every one is public, so what's written from them may be too. Everything that lists, picks or reads
 * a company's pages goes through here.
 */
async function whereReadable({ organizationId, uses }: CompanyReading) {
  const productPages = uses.includes("product")
    ? await listProductPageIds({ archivedAt: null, organizationId })
    : [];

  // What its website said first, which no product points to when we found none on it.
  const firstText = uses.includes("product") ? [{ identityKey: sourceKey(organizationId) }] : [];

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
      { OR: [{ id: { in: productPages } }, ...firstText, inDocuments] },
      { OR: aboutCompany },
      libraryRowsFor({ ownerId: null, teamId: uses.includes("team") ? organizationId : null }),
    ],
    extractedText: { not: null },
    replacedById: null,
  };
}

/** Every web page there is to pick from, by name. Files are always read. */
export async function listCompanyPageNames(reading: CompanyReading) {
  const sources = await prisma.source.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, structure: true, title: true, url: true },
    take: MAX_NAMES,
    where: { AND: [await whereReadable(reading), NOT_A_FILE] },
  });

  return sources.map(({ id, structure, title, url }) => ({
    id,
    title: toSourceTitle({ structure, title }),
    url,
  }));
}

async function listPickedIds({ courseId, where }: { courseId: string; where: SourceWhereInput }) {
  const picks = await prisma.chapterSource.findMany({
    orderBy: { position: "asc" },
    where: { chapter: { homeCourseId: courseId }, source: where },
  });

  return picks.map((pick) => pick.sourceId);
}

/** The web pages a course reads: those picked for it, or the first ones when nothing picked any. */
async function whereOnTheWeb({
  pickedIds,
  pickedOnly,
  uses,
  where,
}: {
  pickedIds: readonly string[];
  pickedOnly: boolean;
  uses: CompanyReading["uses"];
  where: SourceWhereInput;
}): Promise<SourceWhereInput | null> {
  const pages = { AND: [where, NOT_A_FILE] };

  if (pickedOnly || pickedIds.length > 0) {
    return { AND: [pages, { id: { in: [...pickedIds] } }] };
  }

  // A team is taught what it's given, so pages that aren't about the need would be lessons.
  const isLeftOut =
    uses.includes("team") && (await prisma.source.count({ where: pages })) > MAX_PICKED_PAGES;

  return isLeftOut ? null : pages;
}

/**
 * What a course is written from, the most useful first: the company's files, whose names say too
 * little to pick by, and the web pages picked for the course. `pickedOnly` leaves out every file
 * nobody picked.
 */
export async function loadCompanySources({
  courseId,
  pickedOnly = false,
  ...reading
}: CourseReading) {
  const { organizationId, productIds, uses } = reading;
  const where = await whereReadable(reading);
  const pickedIds = courseId ? await listPickedIds({ courseId, where }) : [];
  const web = await whereOnTheWeb({ pickedIds, pickedOnly, uses, where });

  const [files, pages, productPages] = await Promise.all([
    prisma.source.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: READ_COLUMNS,
      take: MAX_SOURCES,
      where: { AND: [where, FILE, ...(pickedOnly ? [{ id: { in: pickedIds } }] : [])] },
    }),
    web
      ? prisma.source.findMany({
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: READ_COLUMNS,
          take: MAX_SOURCES,
          where: web,
        })
      : [],
    pickedIds.length === 0 && productIds.length > 0
      ? listProductPageIds({ archivedAt: null, id: { in: [...productIds] }, organizationId })
      : [],
  ]);

  const first = [
    ...(uses.includes("team") ? files.map((file) => file.id) : []),
    ...pickedIds,
    ...productPages,
  ];

  const places = new Map(first.map((id, index) => [id, index]));
  const placeOf = ({ id }: { id: string }) => places.get(id) ?? first.length;

  return [...files, ...pages]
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
