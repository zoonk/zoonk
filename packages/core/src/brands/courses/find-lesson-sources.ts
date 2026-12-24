import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "../_utils/brand-actor";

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
  const editor = await getCompanyEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const lesson = isUuid(lessonId)
    ? await prisma.lesson.findFirst({
        select: { visibility: true },
        where: { id: lessonId, organizationId: editor.organizationId, ownerId: null },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const contains = typeof words === "string" ? words.trim().slice(0, MAX_WORDS) : "";

  const rows = await prisma.brandDocumentSource.findMany({
    include: {
      document: { select: { _count: { select: { sources: true } }, origin: true, title: true } },
      source: { select: { id: true, title: true } },
    },
    orderBy: [{ document: { title: "asc" } }, { source: { title: "asc" } }, { sourceId: "asc" }],
    take: MAX_SHOWN,
    where: {
      document: {
        archivedAt: null,
        organizationId: editor.organizationId,
        // People outside the team never read where a team's own page is.
        ...(lesson.visibility === "public" && { audience: "public" }),
      },
      ...(contains && {
        OR: [
          { source: { title: { contains, mode: "insensitive" } } },
          { document: { title: { contains, mode: "insensitive" } } },
        ],
      }),
    },
  });

  return {
    sources: rows.map(({ document, source }) => ({
      document: document._count.sources > 1 ? document.title : null,
      hasPages: document.origin === "upload",
      id: source.id,
      title: source.title,
    })),
    status: "ready",
  };
}
