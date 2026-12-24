import "server-only";
import { likePattern, or, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

const MAX_SHOWN = 20;
const MAX_WORDS = 100;

export type LessonSourceChoice = {
  /** The document it's a page of, when that has more than one. */
  document: string | null;
  /** A file has pages of its own to point at. */
  hasPages: boolean;
  id: string;
  title: string;
};

/** The pages of the company's own documents a screen can say it comes from, by words in their title. */
export async function findLessonSources({
  lessonId,
  organizationId,
  words,
}: {
  lessonId: unknown;
  organizationId?: string;
  words: unknown;
}): Promise<BrandRefusal | { sources: LessonSourceChoice[]; status: "ready" }> {
  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const lesson = isUuid(lessonId)
    ? await prisma.orm.public.Lesson.where({
        id: lessonId,
        organizationId: reader.organizationId,
        ownerId: null,
      })
        .select("visibility")
        .first()
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const contains = typeof words === "string" ? words.trim().slice(0, MAX_WORDS) : "";

  const pattern = likePattern.contains(contains);

  const rows = await prisma.orm.public.BrandDocumentSource.where((page) =>
    page.document.some({
      archivedAt: null,
      organizationId: reader.organizationId,
      // People outside the team never read where a team's own page is.
      ...(lesson.visibility === "public" && { audience: "public" as const }),
    }),
  )
    .with(
      (pages) =>
        contains &&
        pages.where((page) =>
          or(
            page.source.some((source) => source.title.ilike(pattern)),
            page.document.some((document) => document.title.ilike(pattern)),
          ),
        ),
    )
    .include("document", (document) =>
      document.select("origin", "title").include("sources", (sources) => sources.count()),
    )
    .include("source", (source) => source.select("id", "title"))
    .orderBy([
      (page) => page.document.title.asc(),
      (page) => page.source.title.asc(),
      (page) => page.sourceId.asc(),
    ])
    .limit(MAX_SHOWN)
    .all();

  return {
    sources: rows.map((row) => {
      const [document, source] = [related(row.document), related(row.source)];

      return {
        document: document.sources > 1 ? document.title : null,
        hasPages: document.origin === "upload",
        id: source.id,
        title: source.title,
      };
    }),
    status: "ready",
  };
}
