import "server-only";
import { type Filter, and, countRows, jsonAt, or, prisma } from "@zoonk/db";
import { libraryRowsFor } from "../../../library/_utils/library-visibility";
import { listProductPageIds } from "../../../library/products/product-pages";
import { type SourceTopic, toSourceTitle } from "../../../library/sources/source-contract";
import { DOCUMENT_USES, type DocumentUse } from "../../documents/contract";

/** What a writer can read at all, of files and again of web pages. */
const MAX_SOURCES = 60;
/** About what the writers of ten short lessons read. A company with no more needs no picking. */
export const MAX_PICKED_PAGES = 12;
/** A company's biggest document, and then some. */
const MAX_NAMES = 2000;

/** An official notice or a table is never about how to use what a company sells. */
const COMPANY_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

const isFile: Filter<"Source"> = (source) => source.kind.eq("upload");
const isWebPage: Filter<"Source"> = (source) => source.kind.neq("upload");

const READ_COLUMNS = [
  "contentHash",
  "extractedText",
  "id",
  "mimeType",
  "structure",
  "title",
] as const;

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
async function whereReadable({ organizationId, uses }: CompanyReading): Promise<Filter<"Source">> {
  const productPages = uses.includes("product")
    ? await listProductPageIds((product) => product.organizationId.eq(organizationId))
    : [];

  const readableTo = libraryRowsFor({
    ownerId: null,
    teamId: uses.includes("team") ? organizationId : null,
  });

  return (source, tools) =>
    and(
      or(
        source.id.in(productPages),
        source.brandDocuments.some((read) =>
          read.document.some((document) =>
            and(
              document.archivedAt.isNull(),
              document.organizationId.eq(organizationId),
              or(
                ...uses.map((use) =>
                  and(
                    document.audience.eq(DOCUMENT_USES[use].audience),
                    document.topic.eq(DOCUMENT_USES[use].topic),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
      or(
        source.structure.isNull(),
        ...COMPANY_TOPICS.map((topic) => jsonAt(tools, source.structure, ["topic"]).eq(topic)),
      ),
      readableTo(source),
      source.extractedText.isNotNull(),
      source.replacedById.isNull(),
    );
}

/** Every web page there is to pick from, by name. Files are always read. */
export async function listCompanyPageNames(reading: CompanyReading) {
  const sources = await prisma.orm.public.Source.where(await whereReadable(reading))
    .where(isWebPage)
    .orderBy([(source) => source.createdAt.asc(), (source) => source.id.asc()])
    .limit(MAX_NAMES)
    .select("id", "structure", "title", "url")
    .all();

  return sources.map(({ id, structure, title, url }) => ({
    id,
    title: toSourceTitle({ structure, title }),
    url,
  }));
}

async function listPickedIds({ courseId, where }: { courseId: string; where: Filter<"Source"> }) {
  const picks = await prisma.orm.public.ChapterSource.where((row) =>
    and(
      row.chapter.some((chapter) => chapter.homeCourseId.eq(courseId)),
      row.source.some(where),
    ),
  )
    .orderBy((row) => row.position.asc())
    .all();

  return picks.map((pick) => pick.sourceId);
}

/** The web pages a course reads: those picked for it, or the first ones when nothing picked any. */
async function whereOnTheWeb({
  pickedIds,
  uses,
  where,
}: {
  pickedIds: readonly string[];
  uses: CompanyReading["uses"];
  where: Filter<"Source">;
}): Promise<Filter<"Source"> | null> {
  const pages: Filter<"Source"> = (source, tools) =>
    and(where(source, tools), isWebPage(source, tools));

  if (pickedIds.length > 0) {
    return (source, tools) => and(pages(source, tools), source.id.in(pickedIds));
  }

  // A team is taught what it's given, so pages that aren't about the need would be lessons.
  const isLeftOut =
    uses.includes("team") &&
    (await countRows(prisma.orm.public.Source.where(pages))) > MAX_PICKED_PAGES;

  return isLeftOut ? null : pages;
}

/**
 * What a course is written from, the most useful first: the company's files, whose names say too
 * little to pick by, and the web pages picked for the course.
 */
export async function loadCompanySources({ courseId, ...reading }: CourseReading) {
  const { organizationId, productIds, uses } = reading;
  const where = await whereReadable(reading);
  const pickedIds = courseId ? await listPickedIds({ courseId, where }) : [];
  const web = await whereOnTheWeb({ pickedIds, uses, where });

  const [files, pages, productPages] = await Promise.all([
    prisma.orm.public.Source.where(where)
      .where(isFile)
      .orderBy([(source) => source.createdAt.desc(), (source) => source.id.asc()])
      .limit(MAX_SOURCES)
      .select(...READ_COLUMNS)
      .all(),
    web
      ? prisma.orm.public.Source.where(web)
          .orderBy([(source) => source.createdAt.asc(), (source) => source.id.asc()])
          .limit(MAX_SOURCES)
          .select(...READ_COLUMNS)
          .all()
      : [],
    pickedIds.length === 0 && productIds.length > 0
      ? listProductPageIds((product) =>
          and(product.id.in(productIds), product.organizationId.eq(organizationId)),
        )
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
