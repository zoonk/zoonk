import "server-only";
import { type BrandDocument, type Source, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { buildSourceIdentityKey, scopeCompanyKey } from "@zoonk/utils/identity-key";
import { type SourceStructure } from "../../library/sources/source-contract";
import { appendTextChange, summarizeTextChange } from "../../library/sources/text-change";
import { type DocumentPage, PAGE_READ_VERSION } from "./_utils/document-page";
import { getMainLanguage } from "./_utils/main-language";

type PageDocument = Pick<BrandDocument, "audience" | "id" | "organizationId">;

type StoredPage = Pick<Source, "contentHash" | "id" | "identityKey" | "readVersion">;

/** Its own row for each company and audience, so no lesson of anyone else's ever reads it. */
function getPageKey({ document, page }: { document: PageDocument; page: { url: string } }): string {
  return scopeCompanyKey({
    key: buildSourceIdentityKey({ contentHash: null, url: page.url }),
    organizationId: document.organizationId,
    teamOnly: document.audience === "team",
  });
}

function toStructure({ links }: DocumentPage): SourceStructure {
  return { images: 0, ...(links?.length && { links }), pages: null, topic: "product" };
}

function toContent({ contentHash, mimeType, text, title, url }: DocumentPage) {
  return {
    contentHash,
    extractedText: text,
    fetchedAt: new Date(),
    mimeType,
    readVersion: PAGE_READ_VERSION,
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
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM sources WHERE id = ${sourceId}::uuid FOR NO KEY UPDATE`);
    const stored = foundRow(await tx.query.sources.findFirst({ where: { id: sourceId } }));

    // Two connected addresses can hold one page, and the slower reading may have fetched it first.
    if (stored.fetchedAt > content.fetchedAt) {
      return;
    }

    const change = summarizeTextChange({
      current: content.extractedText,
      previous: stored.extractedText,
    });

    foundRow(
      await tx
        .update(tables.sources)
        .set({
          ...content,
          ...(change && {
            noticeFailures: 0,
            unnoticedChangedAt: new Date(),
            unnoticedChanges: stored.unnoticedChanges
              ? appendTextChange({ earlier: stored.unnoticedChanges, later: change })
              : change,
            unnoticedFromHash: stored.unnoticedFromHash ?? stored.contentHash,
            unnoticedRevision: sql`${tables.sources.unnoticedRevision} + ${1}`,
          }),
        })
        .where(eq(tables.sources.id, sourceId))
        .returning({ id: tables.sources.id }),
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

  const structure = toStructure(page);
  // Read another way, the same page has another text, which isn't news for its lessons.
  const isReread = stored !== undefined && stored.readVersion < PAGE_READ_VERSION;

  if (stored && (isReread || stored.contentHash === page.contentHash)) {
    foundRow(
      await db
        .update(tables.sources)
        .set({ ...content, structure })
        .where(eq(tables.sources.id, stored.id))
        .returning({ id: tables.sources.id }),
    );

    return stored.id;
  }

  if (stored) {
    await saveChangedPage({ content: { ...content, structure }, sourceId: stored.id });
    return stored.id;
  }

  const { organizationId } = document;
  const identityKey = getPageKey({ document, page });

  const [created] = await db
    .insert(tables.sources)
    .values({
      ...content,
      identityKey,
      kind: "official",
      language,
      organizationId,
      structure,
      visibility: document.audience === "team" ? "private" : "public",
    })
    .onConflictDoNothing({ target: [tables.sources.language, tables.sources.identityKey] })
    .returning({ id: tables.sources.id });

  const source =
    created ??
    foundRow(
      await db.query.sources.findFirst({ columns: { id: true }, where: { identityKey, language } }),
    );

  return source.id;
}

/**
 * Saves nothing once another run reads the document. Returns the page's sources, new ones included,
 * in the pages' order.
 */
export async function saveDocumentPages({
  documentId,
  pages,
  runId,
}: {
  documentId: string;
  pages: readonly DocumentPage[];
  runId: string;
}): Promise<string[]> {
  const document = await db.query.brandDocuments.findFirst({ where: { id: documentId, runId } });

  if (!document) {
    return [];
  }

  const { organizationId } = document;
  const language = await getMainLanguage(organizationId);
  const keyed = new Map(pages.map((page) => [getPageKey({ document, page }), page]));

  const stored = await db.query.sources.findMany({
    columns: { contentHash: true, id: true, identityKey: true, readVersion: true },
    where: { identityKey: { in: [...keyed.keys()] }, organizationId },
  });

  const byKey = new Map(stored.map((source) => [source.identityKey, source]));

  const sourceIds = await Promise.all(
    [...keyed].map(([key, page]) => savePage({ document, language, page, stored: byKey.get(key) })),
  );

  if (sourceIds.length > 0) {
    await db
      .insert(tables.brandDocumentSources)
      .values(sourceIds.map((sourceId) => ({ documentId, sourceId })))
      .onConflictDoNothing();
  }

  return sourceIds;
}
