import { findOfficialSources } from "@zoonk/ai/tasks/research/find-official-sources";
import { type UploadVisibility } from "@zoonk/ai/tasks/research/upload-visibility";
import { readPage } from "@zoonk/core/library/sources/read-page";
import { type SharedUpload, shareSourceUpload } from "@zoonk/core/library/sources/share-upload";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { isSameDocumentTitle } from "../_utils/title-match";

/** Only the title and publisher are searched, never the file's content. */
export async function findPublisherCopiesStep({
  analytics,
  decision,
}: {
  analytics: ResearchAnalytics;
  decision: UploadVisibility;
}): Promise<string[]> {
  "use step";

  const { data } = await findOfficialSources({
    analytics,
    plan: {
      board: decision.publisher,
      country: ANY_COUNTRY,
      edition: null,
      name: decision.title,
      officialDomains: [],
      queries: [[decision.title, decision.publisher].filter(Boolean).join(" ")],
      role: null,
    },
    readPage,
  });

  return data.documents
    .filter(
      (document) =>
        document.kind === "official" &&
        isSameDocumentTitle({ found: document.title, uploaded: decision.title }),
    )
    .map((document) => document.url);
}

export async function shareUploadStep({
  decision,
  sourceId,
  url,
}: {
  decision: UploadVisibility;
  sourceId: string;
  url: string;
}): Promise<SharedUpload | null> {
  "use step";

  return shareSourceUpload({
    language: decision.language,
    publisher: decision.publisher,
    sourceId,
    title: decision.title,
    url,
  });
}
