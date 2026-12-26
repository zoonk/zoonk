import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "../_utils/brand-actor";
import { countSources } from "../documents/_utils/count-sources";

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
    ? await db.query.lessons.findFirst({
        columns: { visibility: true },
        where: { id: lessonId, organizationId: editor.organizationId, ownerId: { isNull: true } },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const contains = typeof words === "string" ? words.trim().slice(0, MAX_WORDS) : "";

  const rows = await db.query.brandDocumentSources.findMany({
    limit: MAX_SHOWN,
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { document: { title: "asc" }, source: { title: "asc" }, sourceId: "asc" },
    where: {
      document: {
        archivedAt: { isNull: true },
        organizationId: editor.organizationId,
        // People outside the team never read where a team's own page is.
        ...(lesson.visibility === "public" && { audience: "public" }),
      },
      ...(contains && {
        OR: [
          { source: { title: { ilike: `%${contains}%` } } },
          { document: { title: { ilike: `%${contains}%` } } },
        ],
      }),
    },
    with: {
      document: { columns: { origin: true, title: true }, extras: { pages: countSources } },
      source: { columns: { id: true, title: true } },
    },
  });

  return {
    sources: rows.map(({ document, source }) => ({
      document: document.pages > 1 ? document.title : null,
      hasPages: document.origin === "upload",
      id: source.id,
      title: source.title,
    })),
    status: "ready",
  };
}
