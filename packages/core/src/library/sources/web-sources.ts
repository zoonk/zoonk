import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { buildSourceIdentityKey } from "@zoonk/utils/identity-key";
import { logWarning } from "@zoonk/utils/logger";
import { getSourceIdentitySearch } from "../identity/kinds/source-identity";
import { resolveLibraryIdentity } from "../identity/resolve-library-identity";
import { toRegistrableDomain } from "../products/product-keys";
import { READABLE_SOURCE_FILTER } from "./_utils/readable-sources";
import { type FetchedDocument, PermanentDocumentError, fetchDocument } from "./fetch-document";
import { getSourceValidUntil } from "./freshness-schedule";
import { hashDocument, hashPreviousReading, parseDocument } from "./parse-document";
import { keepPublicFileCopy } from "./public-file-copy";
import { retitleFileNameSource } from "./retitle-source";
import { getKnownReusePolicy } from "./reuse-policy";
import {
  PDF_CONTENT_TYPE,
  SOURCE_READ_VERSION,
  type SourceStructure,
  type SourceTopic,
  hasOwnFreshnessChecks,
  sourceStructureSchema,
} from "./source-contract";
import { oweSourceChangeNotice } from "./unnoticed-changes";

type WebSource = Omit<Source, "extractedText">;

export type StoreWebSourceInput = {
  url: string;
  kind: "official" | "secondary";
  language: string;
  publisher: string | null;
  title: string;
  topic: SourceTopic;
  /** Checks the address the fetch ended at, after redirects; a page it rejects is never stored. */
  acceptUrl?: (url: string) => boolean;
};

export async function parseFetchedWebDocument(document: FetchedDocument, topic?: SourceTopic) {
  const parsed = await parseDocument({
    bytes: document.bytes,
    charset: document.charset,
    contentType: document.contentType,
    topic,
  });

  return {
    contentHash: hashDocument({
      bytes: document.bytes,
      text: topic === "dataArtifact" ? null : parsed.text,
    }),
    contentType: document.contentType,
    document,
    parsed,
    url: document.url,
  };
}

export async function fetchAndParse(url: string, topic?: SourceTopic) {
  return parseFetchedWebDocument(await fetchDocument(url), topic);
}

export function toDownload(fetched: Awaited<ReturnType<typeof fetchAndParse>>) {
  const { contentHash, contentType, document } = fetched;
  return { bytes: document.bytes, contentHash, contentType };
}

function hashStoredReading(
  reading: Parameters<typeof hashPreviousReading>[0] & { topic: SourceTopic },
) {
  return reading.version < SOURCE_READ_VERSION &&
    hasOwnFreshnessChecks(reading.topic) &&
    reading.topic !== "dataArtifact"
    ? hashPreviousReading(reading)
    : null;
}

function toStructure({
  parsed,
  topic,
}: {
  parsed: { images: unknown[]; pages: number | null };
  topic: SourceTopic;
}): SourceStructure {
  return { images: parsed.images.length, pages: parsed.pages, topic };
}

function toSourceContent({
  fetched,
  now,
  topic,
  validUntil,
}: {
  fetched: Awaited<ReturnType<typeof fetchAndParse>>;
  now: Date;
  topic: SourceTopic;
  validUntil: Date | undefined;
}) {
  return {
    contentHash: fetched.contentHash,
    extractedText: fetched.parsed.text,
    fetchedAt: now,
    mimeType: fetched.contentType,
    readVersion: SOURCE_READ_VERSION,
    structure: toStructure({ parsed: fetched.parsed, topic }),
    validUntil,
  };
}

function saveChangedContent({
  content,
  previousReadingHash,
  sourceId,
  topic,
}: {
  content: ReturnType<typeof toSourceContent> & { title?: string };
  previousReadingHash: string | null;
  sourceId: string;
  topic: SourceTopic;
}): Promise<WebSource> {
  return prisma.$transaction(async (tx) => {
    const owed = await oweSourceChangeNotice({
      contentHash: content.contentHash,
      previousReadingHash,
      sourceId,
      text: content.extractedText,
      topic,
      tx,
    });

    return tx.source.update({
      data: { ...content, ...owed },
      omit: { extractedText: true },
      where: { id: sourceId },
    });
  });
}

export async function storeWebSource(
  input: StoreWebSourceInput,
  prepared?: Awaited<ReturnType<typeof parseFetchedWebDocument>>,
): Promise<WebSource> {
  const fetched = prepared ?? (await fetchAndParse(input.url, input.topic));

  if (input.acceptUrl && !input.acceptUrl(fetched.url)) {
    throw new PermanentDocumentError(
      `${input.url} redirected to ${fetched.url}, which isn't accepted`,
    );
  }

  const urlKey = buildSourceIdentityKey({ contentHash: null, url: fetched.url });
  const identityKey = input.topic === "dataArtifact" ? `data-artifact:${urlKey}` : urlKey;
  const where = { languageIdentity: { identityKey, language: input.language } };
  const now = new Date();

  const content = toSourceContent({
    fetched,
    now,
    topic: input.topic,
    validUntil: getSourceValidUntil({ fetchedAt: now, topic: input.topic }),
  });

  const stored = await prisma.source.findUnique({
    select: { contentHash: true, id: true, readVersion: true },
    where,
  });

  if (stored) {
    await retitleFileNameSource({ sourceId: stored.id, title: input.title });
  }

  const saved =
    stored && stored.contentHash !== content.contentHash
      ? await saveChangedContent({
          content,
          previousReadingHash: await hashStoredReading({
            document: fetched.document,
            topic: input.topic,
            version: stored.readVersion,
          }),
          sourceId: stored.id,
          topic: input.topic,
        })
      : await upsertWebSource({ content, fetched, identityKey, input, where });

  await keepPublicFileCopy({
    download: toDownload(fetched),
    previousHash: stored?.contentHash,
    sourceId: saved.id,
  });

  return saved;
}

function upsertWebSource({
  content,
  fetched,
  identityKey,
  input,
  where,
}: {
  content: ReturnType<typeof toSourceContent>;
  fetched: Awaited<ReturnType<typeof fetchAndParse>>;
  identityKey: string;
  input: StoreWebSourceInput;
  where: { languageIdentity: { identityKey: string; language: string } };
}): Promise<WebSource> {
  return prisma.source.upsert({
    create: {
      ...content,
      identityKey,
      kind: input.kind,
      language: input.language,
      publisher: input.publisher,
      reusePolicy:
        getKnownReusePolicy({ publisher: input.publisher, url: fetched.url }) ?? undefined,
      title: input.title,
      url: fetched.url,
      visibility: "public",
    },
    omit: { extractedText: true },
    update: content,
    where,
  });
}

export async function getWebSourceSearchSubject(
  input: Pick<StoreWebSourceInput, "language" | "publisher" | "title" | "url">,
) {
  const search = getSourceIdentitySearch({ ...input, contentHash: null, kind: "source" });
  return (await search.findExact()) ? null : search.aiSubject;
}

export async function findWebSourceCopy({
  analytics,
  searchTerms,
  ...input
}: Pick<StoreWebSourceInput, "language" | "publisher" | "title" | "url"> & {
  analytics?: Parameters<typeof resolveLibraryIdentity>[0]["analytics"];
  searchTerms?: readonly string[];
}): Promise<string | null> {
  const resolution = await resolveLibraryIdentity({
    analytics,
    request: { ...input, contentHash: null, kind: "source" },
    searchTerms,
  });

  return resolution.kind === "existing" && resolution.match === "search" ? resolution.id : null;
}

export async function listReadableSourceIds(sourceIds: readonly string[]): Promise<string[]> {
  if (sourceIds.length === 0) {
    return [];
  }

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT s.id FROM sources s
    WHERE s.id = ANY(${[...sourceIds]}::uuid[]) AND ${READABLE_SOURCE_FILTER}`;

  const readable = new Set(rows.map((row) => row.id));

  return sourceIds.filter((id) => readable.has(id));
}

export type SourceRefresh = { source: WebSource; status: "changed" | "unchanged" };

async function refreshSource(source: WebSource | null): Promise<SourceRefresh | null> {
  if (!source?.url) {
    return null;
  }

  const topic = sourceStructureSchema.safeParse(source.structure).data?.topic ?? "regulation";
  const fetched = await fetchAndParse(source.url, topic);
  const now = new Date();

  // A product page was official where research found it; another site's page never replaces it.
  if (topic === "product" && toRegistrableDomain(fetched.url) !== toRegistrableDomain(source.url)) {
    throw new PermanentDocumentError(`${source.url} now redirects to ${fetched.url}`);
  }

  const validUntil = topic === "exam" ? undefined : getSourceValidUntil({ fetchedAt: now, topic });

  const status = fetched.contentHash === source.contentHash ? "unchanged" : "changed";

  const saved =
    status === "unchanged"
      ? await prisma.source.update({
          data: { fetchedAt: now, readVersion: SOURCE_READ_VERSION, validUntil },
          omit: { extractedText: true },
          where: { id: source.id },
        })
      : await saveChangedContent({
          content: toSourceContent({ fetched, now, topic, validUntil }),
          previousReadingHash: await hashStoredReading({
            document: fetched.document,
            topic,
            version: source.readVersion,
          }),
          sourceId: source.id,
          topic,
        });

  await keepPublicFileCopy({
    download: toDownload(fetched),
    previousHash: source.contentHash,
    sourceId: source.id,
  });

  return { source: saved, status };
}

export async function refreshWebSource(sourceId: string): Promise<SourceRefresh | null> {
  return refreshSource(
    await prisma.source.findUnique({ omit: { extractedText: true }, where: { id: sourceId } }),
  );
}

/** A staff re-read can include an older PDF that was stored as an annex to the primary notice. */
export async function refreshOlderExamPdfs(sourceIds: string[]): Promise<void> {
  const sources = await prisma.source.findMany({
    omit: { extractedText: true },
    where: {
      id: { in: sourceIds },
      mimeType: PDF_CONTENT_TYPE,
      ownerId: null,
      readVersion: { lt: SOURCE_READ_VERSION },
      url: { not: null },
      visibility: "public",
    },
  });

  await Promise.all(
    sources.map((source) =>
      refreshSource(source).catch((error: unknown) => {
        if (!(error instanceof PermanentDocumentError)) {
          throw error;
        }

        logWarning("The publisher no longer serves a PDF used by this exam.", error);
      }),
    ),
  );
}
