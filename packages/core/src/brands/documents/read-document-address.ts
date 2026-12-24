import "server-only";
import { chunk } from "@zoonk/utils/chunk";
import { getMainLanguage } from "./_utils/main-language";
import { type DocumentToRead, type ReadingOutcome } from "./document-reading";
import { readGithubFolder } from "./read-github-folder";
import { readSite } from "./read-site";
import { saveDocumentPages } from "./save-document-pages";

const PAGES_PER_SAVE = 25;

async function readFolder({
  documentId,
  known,
  language,
  maxPages,
  runId,
  url,
}: {
  documentId: string;
  known: readonly string[];
  language: string;
  maxPages: number;
  runId: string;
  url: string;
}): Promise<ReadingOutcome> {
  const folder = await readGithubFolder({ language, maxPages, url });

  if (folder.status !== "read") {
    return { problem: folder.status, status: "failed" };
  }

  for (const pages of chunk(folder.pages, PAGES_PER_SAVE)) {
    // oxlint-disable-next-line no-await-in-loop -- A thousand pages at once would take every connection.
    await saveDocumentPages({ documentId, pages, runId });
  }

  const kept = new Set(folder.pages.map((page) => page.url));
  return { found: folder.found, gone: known.filter((page) => !kept.has(page)), status: "read" };
}

/** Internal workflow bridge: reads and saves the pages of an address. Safe to run again. */
export async function readDocumentAddress({
  document: { known, maxPages, organizationId, origin, ownDomain, url },
  documentId,
  runId,
}: {
  document: DocumentToRead;
  documentId: string;
  runId: string;
}): Promise<ReadingOutcome> {
  if (!url) {
    return { problem: "notFound", status: "failed" };
  }

  const language = await getMainLanguage(organizationId);

  return origin === "github"
    ? readFolder({ documentId, known, language, maxPages, runId, url })
    : readSite({
        address: url,
        known,
        language,
        maxPages,
        ownDomain,
        savePages: (pages) => saveDocumentPages({ documentId, pages, runId }),
      });
}
