import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type FindOfficialSourcesParams,
  type FoundSourceDocument,
  findOfficialSources,
} from "@zoonk/ai/tasks/research/find-official-sources";
import { type ExamResearchPlan, type ResearchTopic } from "@zoonk/ai/tasks/research/research-plan";
import { type SourceResearchPlan } from "@zoonk/ai/tasks/research/source-research-plan";
import { type UploadVisibility } from "@zoonk/ai/tasks/research/upload-visibility";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { toSourceUrl } from "./fetch-document";
import { readPage } from "./read-page";
import { type ResearchAnalytics } from "./research-analytics";
import { isSameDocumentTitle } from "./title-match";

/** The prompt asks for 3 at most. */
const MAX_COPIES = 3;

function selectDocuments(documents: FoundSourceDocument[]): FoundSourceDocument[] {
  const withUrls = documents.flatMap((document) => {
    const url = toSourceUrl(document.url);
    return url ? [{ ...document, url }] : [];
  });

  const unique = [...new Map(withUrls.map((document) => [document.url, document])).values()];

  return unique.toSorted(
    (first, second) => Number(second.kind === "official") - Number(first.kind === "official"),
  );
}

function getSite(url: string): string {
  return new URL(url).hostname.replace(/^www\./u, "");
}

/** A site that refuses downloads refuses them on its other addresses too (vunesp.com.br and documento.vunesp.com.br). */
function selectCopies({
  documents,
  unreadable,
}: {
  documents: FoundSourceDocument[];
  unreadable: readonly string[];
}): FoundSourceDocument[] {
  const blocked = unreadable.map((url) => getSite(url));

  const isBlocked = (url: string) => {
    const site = getSite(url);
    return blocked.some((other) => site === other || site.endsWith(`.${other}`));
  };

  return selectDocuments(documents)
    .filter((document) => !isBlocked(document.url))
    .slice(0, MAX_COPIES);
}

async function searchSources(
  input: Pick<
    FindOfficialSourcesParams,
    "analytics" | "plan" | "serviceTier" | "topic" | "unreadable"
  >,
) {
  const { data } = await findOfficialSources({ ...input, readPage });
  return data;
}

/** The search tool is the `find-official-sources` eval's pick. */
export async function findSources({
  analytics,
  plan,
  serviceTier,
  topic,
  unreadable = [],
}: {
  analytics: ResearchAnalytics;
  plan: ExamResearchPlan | SourceResearchPlan;
  serviceTier?: ServiceTier;
  topic: ResearchTopic;
  unreadable?: string[];
}): Promise<{ board: string | null; documents: FoundSourceDocument[]; officialFound: boolean }> {
  const data = await searchSources({ analytics, plan, serviceTier, topic, unreadable });

  const documents =
    unreadable.length > 0
      ? selectCopies({ documents: data.documents, unreadable })
      : selectDocuments(data.documents);

  return { board: data.board, documents, officialFound: data.officialFound };
}

/** Only the title and publisher are searched, never the file's content. */
export async function findPublisherCopies({
  analytics,
  decision,
}: {
  analytics: ResearchAnalytics;
  decision: UploadVisibility;
}): Promise<string[]> {
  const data = await searchSources({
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
  });

  return data.documents
    .filter(
      (document) =>
        document.kind === "official" &&
        isSameDocumentTitle({ found: document.title, uploaded: decision.title }),
    )
    .map((document) => document.url);
}
