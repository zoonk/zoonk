import "server-only";
import { type BrandDocument, type Source, prisma } from "@zoonk/db";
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
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sources WHERE id = ${sourceId}::uuid FOR NO KEY UPDATE`;
    const stored = await tx.source.findUniqueOrThrow({ where: { id: sourceId } });

    // Two connected addresses can hold one page, and the slower reading may have fetched it first.
    if (stored.fetchedAt > content.fetchedAt) {
      return;
    }

    const change = summarizeTextChange({
      current: content.extractedText,
      previous: stored.extractedText,
    });

    await tx.source.update({
      data: {
        ...content,
        ...(change && {
          noticeFailures: 0,
          unnoticedChangedAt: new Date(),
          unnoticedChanges: stored.unnoticedChanges
            ? appendTextChange({ earlier: stored.unnoticedChanges, later: change })
            : change,
          unnoticedFromHash: stored.unnoticedFromHash ?? stored.contentHash,
          unnoticedRevision: { increment: 1 },
        }),
      },
      where: { id: sourceId },
    });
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
    await prisma.source.update({
      data: { fetchedAt: content.fetchedAt, title: page.title },
      where: { id: stored.id },
    });

    return stored.id;
  }

  if (stored) {
    await saveChangedPage({ content, sourceId: stored.id });
    return stored.id;
  }

  const { organizationId } = document;
  const identityKey = getPageKey({ document, page });

  const created = await prisma.source.upsert({
    create: {
      ...content,
      identityKey,
      kind: "official",
      language,
      organizationId,
      structure: { images: 0, pages: null, topic: "product" },
      visibility: document.audience === "team" ? "private" : "public",
    },
    select: { id: true },
    update: {},
    where: { languageIdentity: { identityKey, language } },
  });

  return created.id;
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
  const document = await prisma.brandDocument.findUnique({ where: { id: documentId, runId } });

  if (!document) {
    return [];
  }

  const { organizationId } = document;
  const language = await getMainLanguage(organizationId);
  const keyed = new Map(pages.map((page) => [getPageKey({ document, page }), page]));

  const stored = await prisma.source.findMany({
    select: { contentHash: true, id: true, identityKey: true },
    where: { identityKey: { in: [...keyed.keys()] }, organizationId },
  });

  const byKey = new Map(stored.map((source) => [source.identityKey, source]));

  const sourceIds = await Promise.all(
    [...keyed].map(([key, page]) => savePage({ document, language, page, stored: byKey.get(key) })),
  );

  await prisma.brandDocumentSource.createMany({
    data: sourceIds.map((sourceId) => ({ documentId, sourceId })),
    skipDuplicates: true,
  });

  return sourceIds;
}
