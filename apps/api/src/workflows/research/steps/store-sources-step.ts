import { type FoundSourceDocument } from "@zoonk/ai/tasks/research/find-official-sources";
import { writeSourceSearchTerms } from "@zoonk/core/library/identity/write-search-terms";
import { PermanentDocumentError } from "@zoonk/core/library/sources/fetch-document";
import { type SourceTopic } from "@zoonk/core/library/sources/source-contract";
import { isOfficialSite } from "@zoonk/core/library/sources/source-lookup-identity";
import {
  findWebSourceCopy,
  getWebSourceSearchSubject,
  listReadableSourceIds,
  storeWebSource,
} from "@zoonk/core/library/sources/web-sources";
import { safeAsync } from "@zoonk/utils/error";
import { FatalError } from "workflow";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { readPublicPages } from "../read-upload-workflow";

export type StoredSource = {
  documentType: FoundSourceDocument["documentType"];
  kind: "official" | "secondary";
  sourceId: string;
};

type StoreSourceInput = {
  analytics?: ResearchAnalytics;
  document: FoundSourceDocument;
  language: string;
  /** A page that ends anywhere else is never stored. */
  officialDomains?: string[];
  topic: SourceTopic;
};

async function sourceSearchSubjectStep(input: StoreSourceInput) {
  "use step";
  return getWebSourceSearchSubject({ ...input.document, language: input.language });
}

async function sourceSearchTermsStep(input: Parameters<typeof writeSourceSearchTerms>[0]) {
  "use step";
  return writeSourceSearchTerms(input);
}

async function findSourceCopyStep({
  input,
  searchTerms,
}: {
  input: StoreSourceInput;
  searchTerms: string[];
}) {
  "use step";

  return findWebSourceCopy({
    ...input.document,
    analytics: input.analytics,
    language: input.language,
    searchTerms,
  });
}

async function storeDownloadedSourceStep(input: StoreSourceInput): Promise<string> {
  "use step";

  const { officialDomains } = input;

  const { data, error } = await safeAsync(() =>
    storeWebSource({
      ...input.document,
      ...(officialDomains && {
        acceptUrl: (url) => isOfficialSite({ domains: officialDomains, url }),
      }),
      language: input.language,
      readScan: readPublicPages,
      topic: input.topic,
    }),
  );

  if (error instanceof PermanentDocumentError) {
    throw new FatalError(error.message);
  }

  if (error) {
    throw error;
  }

  return data.id;
}

export async function storeSource(input: StoreSourceInput): Promise<StoredSource> {
  // A copy the Library holds can sit on any site, and one that must be official is downloaded.
  const subject = input.officialDomains ? null : await sourceSearchSubjectStep(input);

  const copyId = subject
    ? await findSourceCopyStep({
        input,
        searchTerms: await sourceSearchTermsStep({
          analytics: input.analytics,
          subjects: [subject],
        }),
      })
    : null;

  const sourceId = copyId ?? (await storeDownloadedSourceStep(input));
  return { documentType: input.document.documentType, kind: input.document.kind, sourceId };
}

function uniqueSources(sources: StoredSource[]): StoredSource[] {
  return sources.filter(
    (source, index) => sources.findIndex((other) => other.sourceId === source.sourceId) === index,
  );
}

export async function keepReadableSourcesStep(stored: StoredSource[]): Promise<StoredSource[]> {
  "use step";

  const readable = new Set(await listReadableSourceIds(stored.map((source) => source.sourceId)));

  return uniqueSources(stored.filter((source) => readable.has(source.sourceId)));
}
