import "server-only";
import {
  type FindDataTableParams,
  type FoundDataTable,
} from "@zoonk/ai/tasks/data-tables/find-data-table";
import { type DataTableDocument } from "@zoonk/ai/tasks/data-tables/read-data-table";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { PermanentDocumentError, fetchDocument, toSourceUrl } from "../sources/fetch-document";
import { isOfficialSite } from "../sources/source-lookup-identity";
import { parseFetchedWebDocument, storeWebSource } from "../sources/web-sources";
import { type DataGrid, readDataGrids } from "./data-grids";

type Request = FindDataTableParams["request"];

type Artifact = {
  documents: DataTableDocument[];
  tables: DataGrid[];
  sourceId: string;
  sourceHash: string;
};

export function officialDataTableUrl({
  request,
  url,
}: {
  request: Request;
  url: string | null;
}): string | null {
  const sourceUrl = url ? toSourceUrl(url) : null;
  return isOfficialSite({ domains: request.officialDomains, url: sourceUrl }) ? sourceUrl : null;
}

export function acceptsFoundDataTable({
  candidate,
  request,
}: {
  candidate: FoundDataTable;
  request: Request;
}): boolean {
  return (
    candidate.official &&
    officialDataTableUrl({ request, url: candidate.artifactUrl }) !== null &&
    (candidate.pageUrl === null ||
      officialDataTableUrl({ request, url: candidate.pageUrl }) !== null)
  );
}

async function fetchTableDocument({ request, url }: { request: Request; url: string }) {
  const { data, error } = await safeAsync(() => fetchDocument(url));

  if (error instanceof PermanentDocumentError) {
    return null;
  }

  if (error) {
    throw error;
  }

  return officialDataTableUrl({ request, url: data.url }) ? data : null;
}

async function storeTableDocument({
  candidate,
  document,
  request,
  role,
}: {
  candidate: FoundDataTable;
  document: Awaited<ReturnType<typeof fetchDocument>>;
  request: Request;
  role: DataTableDocument["role"];
}) {
  const topic = role === "artifact" ? "dataArtifact" : "data";
  const { data: parsed, error } = await safeAsync(() => parseFetchedWebDocument(document, topic));

  if (error) {
    logWarning("A data table's page couldn't be parsed, so it's skipped", error.name);
  }

  if (!parsed?.parsed.text) {
    return null;
  }

  const source = await storeWebSource(
    {
      kind: "official",
      language: request.language,
      publisher: request.publisher,
      title: candidate.title,
      topic,
      url: document.url,
    },
    parsed,
  );

  return { document: { role, text: parsed.parsed.text, url: parsed.url }, source };
}

export async function loadDataTableArtifact({
  candidate,
  request,
}: {
  candidate: FoundDataTable;
  request: Request;
}): Promise<Artifact | null> {
  if (!acceptsFoundDataTable({ candidate, request })) {
    return null;
  }

  const artifact = await fetchTableDocument({ request, url: candidate.artifactUrl });

  if (!artifact) {
    return null;
  }

  const { data: tables, error } = await safeAsync(() => readDataGrids(artifact));

  if (error) {
    logWarning("A data table's file couldn't be read, so it's skipped", error.name);
  }

  if (!tables?.length) {
    return null;
  }

  const primary = await storeTableDocument({
    candidate,
    document: artifact,
    request,
    role: "artifact",
  });

  if (!primary) {
    return null;
  }

  const page =
    candidate.pageUrl && candidate.pageUrl !== candidate.artifactUrl
      ? await fetchTableDocument({ request, url: candidate.pageUrl })
      : null;

  const metadata =
    page && page.url !== artifact.url
      ? await storeTableDocument({ candidate, document: page, request, role: "page" })
      : null;

  if (candidate.pageUrl && candidate.pageUrl !== candidate.artifactUrl && !page) {
    return null;
  }

  return {
    documents: [primary.document, ...(metadata ? [metadata.document] : [])],
    sourceHash: primary.source.contentHash,
    sourceId: primary.source.id,
    tables,
  };
}
