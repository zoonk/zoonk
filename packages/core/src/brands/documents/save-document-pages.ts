import "server-only";
import {
  type BrandDocument,
  type Source,
  and,
  found,
  newSource,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { buildSourceIdentityKey, scopeCompanyKey } from "@zoonk/utils/identity-key";
import { SOURCE_READ_VERSION, type SourceStructure } from "../../library/sources/source-contract";
import { appendTextChange, summarizeTextChange } from "../../library/sources/text-change";
import { type DocumentPage } from "./_utils/document-page";
import { getMainLanguage } from "./_utils/main-language";

type PageDocument = Pick<BrandDocument, "audience" | "id" | "organizationId">;

type StoredPage = Pick<Source, "contentHash" | "id" | "identityKey">;

/** Its own row for each company and audience, so no lesson of anyone else's ever reads it. */
function getPageKey({ document, page }: { document: PageDocument; page: { url: string } }): string {
  return scopeCompanyKey({
    key: buildSourceIdentityKey({ contentHash: null, url: page.url }),
    organizationId: document.organizationId,
    teamOnly: document.audience === "team",
  });
}

function toContent({ contentHash, mimeType, text, title, url }: DocumentPage) {
  return {
    contentHash,
    extractedText: text,
    fetchedAt: new Date(),
    mimeType,
    readVersion: SOURCE_READ_VERSION,
    title,
    url,
  };
}

/**
 * Keeps what changed until its lessons are checked. A page that changes again first adds to what's
 * kept, so the check reads both changes.
 */
export async function saveChangedPage({
  content,
  sourceId,
}: {
  content: Pick<Source, "contentHash" | "fetchedAt" | "mimeType" | "readVersion" | "title"> & {
    blobUrl?: string;
    extractedText: string;
    structure?: SourceStructure;
    url?: string;
  };
  sourceId: string;
}): Promise<void> {
  await prisma.transaction(async (tx) => {
    await queryRows(
      sql`SELECT id FROM sources WHERE id = ${sourceId}::uuid FOR NO KEY UPDATE`,
      {},
      tx,
    );

    const stored = await tx.orm.public.Source.where({ id: sourceId }).firstOrThrow();

    const change = summarizeTextChange({
      current: content.extractedText,
      previous: stored.extractedText,
    });

    await found(
      tx.orm.public.Source.where({ id: sourceId }).updateAll((source, { fns }) => ({
        ...content,
        ...(change && {
          noticeFailures: 0,
          unnoticedChangedAt: new Date(),
          unnoticedChanges: stored.unnoticedChanges
            ? appendTextChange({ earlier: stored.unnoticedChanges, later: change })
            : change,
          unnoticedFromHash: stored.unnoticedFromHash ?? stored.contentHash,
          unnoticedRevision: fns.add(source.unnoticedRevision, 1),
        }),
      })),
    );
  });
}

async function savePage({
  document,
  language,
  page,
  stored,
}: {
  document: PageDocument;
  language: string;
  page: DocumentPage;
  stored: StoredPage | undefined;
}): Promise<string> {
  const content = toContent(page);

  if (stored && stored.contentHash === page.contentHash) {
    await found(
      prisma.orm.public.Source.where({ id: stored.id }).updateAll({
        fetchedAt: content.fetchedAt,
        title: page.title,
      }),
    );

    return stored.id;
  }

  if (stored) {
    await saveChangedPage({ content, sourceId: stored.id });
    return stored.id;
  }

  const { organizationId } = document;
  const identityKey = getPageKey({ document, page });

  const created = await prisma.orm.public.Source.select("id").upsert({
    conflictOn: ["language", "identityKey"],
    create: newSource({
      ...content,
      identityKey,
      kind: "official",
      language,
      organizationId,
      structure: { images: 0, pages: null, topic: "product" },
      visibility: document.audience === "team" ? "private" : "public",
    }),
    update: {},
  });

  return created.id;
}

/** Only the run reading the document may call it. Returns the page's sources, new ones included. */
export async function saveDocumentPages({
  documentId,
  pages,
}: {
  documentId: string;
  pages: readonly DocumentPage[];
}): Promise<string[]> {
  const document = await prisma.orm.public.BrandDocument.where({ id: documentId }).firstOrThrow();
  const { organizationId } = document;
  const language = await getMainLanguage(organizationId);
  const keyed = new Map(pages.map((page) => [getPageKey({ document, page }), page]));

  const stored = await prisma.orm.public.Source.where((row) =>
    and(row.identityKey.in([...keyed.keys()]), row.organizationId.eq(organizationId)),
  )
    .select("contentHash", "id", "identityKey")
    .all();

  const byKey = new Map(stored.map((source) => [source.identityKey, source]));

  const sourceIds = await Promise.all(
    [...keyed].map(([key, page]) => savePage({ document, language, page, stored: byKey.get(key) })),
  );

  await prisma.orm.public.BrandDocumentSource.createAndCount(
    sourceIds.map((sourceId) => ({ documentId, sourceId })),
    { onConflict: "skip" },
  );

  return sourceIds;
}
