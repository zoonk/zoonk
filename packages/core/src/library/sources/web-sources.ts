import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { buildSourceIdentityKey } from "@zoonk/utils/identity-key";
import { getSourceIdentitySearch } from "../identity/kinds/source-identity";
import { resolveLibraryIdentity } from "../identity/resolve-library-identity";
import { toRegistrableDomain } from "../products/registrable-domain";
import { documentStructure } from "./_utils/page-readings";
import { READABLE_SOURCE_FILTER } from "./_utils/readable-sources";
import { fetchReadableDocument } from "./_utils/refused-sources";
import { type FetchedDocument, PermanentDocumentError } from "./fetch-document";
import { getSourceValidUntil } from "./freshness-schedule";
import { hashDocument, parseDocument } from "./parse-document";
import { keepPublicFileCopy } from "./public-file-copy";
import {
  type ReadScan,
  keepExamReading,
  matchStoredReading,
  readPublicText,
} from "./read-public-pdf";
import { retitleFileNameSource } from "./retitle-source";
import { getKnownReusePolicy } from "./reuse-policy";
import {
  SOURCE_READ_VERSION,
  type SourceStructure,
  type SourceTopic,
  sourceStructureSchema,
} from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { oweSourceChangeNotice } from "./unnoticed-changes";

type WebSource = Omit<Source, "extractedText">;

export type StoreWebSourceInput = {
  url: string;
  kind: "official" | "secondary";
  language: string;
  publisher: string | null;
  title: string;
  topic: SourceTopic;
  /** A guideline's edition when its title doesn't name it, which a later reading of new text drops. */
  edition?: string | null;
  readScan?: ReadScan;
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
      ...parsed,
      text: topic === "dataArtifact" ? null : parsed.text,
    }),
    contentType: document.contentType,
    document,
    parsed,
    url: document.url,
  };
}

export async function fetchAndParse(url: string, topic?: SourceTopic) {
  return parseFetchedWebDocument(await fetchReadableDocument({ topic, url }), topic);
}

export function toDownload(fetched: Awaited<ReturnType<typeof fetchAndParse>>) {
  const { contentHash, contentType, document } = fetched;
  return { bytes: document.bytes, contentHash, contentType };
}

async function toSourceContent({
  edition,
  fetched,
  now,
  readScan,
  topic,
  validUntil,
}: {
  edition?: string | null;
  fetched: Awaited<ReturnType<typeof fetchAndParse>>;
  now: Date;
  readScan?: ReadScan;
  topic: SourceTopic;
  validUntil: Date | undefined;
}) {
  return {
    contentHash: fetched.contentHash,
    ...(await readPublicText({
      bytes: fetched.document.bytes,
      contentHash: fetched.contentHash,
      parsed: fetched.parsed,
      readScan,
      topic,
    })),
    fetchedAt: now,
    mimeType: fetched.contentType,
    readVersion: SOURCE_READ_VERSION,
    structure: {
      ...documentStructure(fetched.parsed),
      ...(edition && { edition }),
      topic,
    } satisfies SourceStructure,
    validUntil,
  };
}

function saveChangedContent({
  content,
  previousReading,
  sourceId,
  topic,
}: {
  content: Awaited<ReturnType<typeof toSourceContent>> & { title?: string };
  previousReading: Awaited<ReturnType<typeof matchStoredReading>>;
  sourceId: string;
  topic: SourceTopic;
}): Promise<WebSource> {
  return prisma.$transaction(async (tx) => {
    const scanned =
      content.mimeType === PDF_CONTENT_TYPE &&
      (Boolean(content.structure.visualPages) || !content.extractedText);

    const owed = await oweSourceChangeNotice({
      contentHash: content.contentHash,
      previousReadingHash: previousReading?.hash ?? null,
      scanned,
      sourceId,
      text: content.extractedText,
      topic,
      tx,
    });

    const saved = await tx.source.update({
      data: { ...content, ...owed },
      omit: { extractedText: true },
      where: { id: sourceId },
    });

    if (previousReading?.sameFile && previousReading.hash !== saved.contentHash) {
      await keepExamReading({
        contentHash: saved.contentHash,
        previousHash: previousReading.hash,
        sourceId,
        tx,
      });
    }

    return saved;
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

  const content = await toSourceContent({
    edition: input.edition,
    fetched,
    now,
    readScan: input.readScan,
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
          previousReading: await matchStoredReading({ fetched, stored, topic: input.topic }),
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
  content: Awaited<ReturnType<typeof toSourceContent>>;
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

/** Only a copy from the document's own site: another site's file can carry its title and say something else. */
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

  if (resolution.kind !== "existing" || resolution.match !== "search") {
    return null;
  }

  const copy = await prisma.source.findUnique({
    select: { url: true },
    where: { id: resolution.id },
  });

  const site = toRegistrableDomain(input.url);
  return site && copy?.url && toRegistrableDomain(copy.url) === site ? resolution.id : null;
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

export async function refreshWebSource(
  sourceId: string,
  readScan?: ReadScan,
): Promise<SourceRefresh | null> {
  const source = await prisma.source.findUnique({
    omit: { extractedText: true },
    where: { id: sourceId },
  });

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

  const needsReading =
    fetched.parsed.visualPages &&
    (source.readVersion < SOURCE_READ_VERSION || (readScan && source.readState !== "read"));

  const saved =
    status === "unchanged" && !needsReading
      ? await prisma.source.update({
          data: { fetchedAt: now, readVersion: SOURCE_READ_VERSION, validUntil },
          omit: { extractedText: true },
          where: { id: source.id },
        })
      : await saveChangedContent({
          content: await toSourceContent({ fetched, now, readScan, topic, validUntil }),
          previousReading: await matchStoredReading({ fetched, stored: source, topic }),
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
