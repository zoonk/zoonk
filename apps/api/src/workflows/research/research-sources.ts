import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type FoundSourceDocument } from "@zoonk/ai/tasks/research/find-official-sources";
import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { type SourceResearchPlan } from "@zoonk/ai/tasks/research/source-research-plan";
import { type ResearchGoal } from "@zoonk/core/library/sources/plan-research";
import {
  type ResearchAnalytics,
  toPlanAnalytics,
} from "@zoonk/core/library/sources/research-analytics";
import { hasOwnFreshnessChecks } from "@zoonk/core/library/sources/source-contract";
import { type ResearchSourceTopic } from "@zoonk/core/library/sources/stored-research-sources";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { type ResearchResult } from "./research-result";
import { findSourcesStep } from "./steps/find-sources-step";
import { findStoredSourcesStep } from "./steps/find-stored-sources-step";
import { linkGoalToSourcesStep } from "./steps/link-goal-step";
import { planSharedSourceSearchStep } from "./steps/plan-research-step";
import {
  type StoredSource,
  keepReadableSourcesStep,
  storeSource,
} from "./steps/store-sources-step";

export type ResearchContext<TPlan extends ExamResearchPlan | SourceResearchPlan> = {
  analytics: ResearchAnalytics;
  goal: ResearchGoal;
  plan: TPlan;
  uploads: string[];
};

type SourceTopic = "exam" | ResearchSourceTopic;

async function storeDocuments({
  analytics,
  documents,
  language,
  topic,
}: {
  analytics: ResearchAnalytics;
  documents: FoundSourceDocument[];
  language: string;
  topic: SourceTopic;
}): Promise<{ stored: StoredSource[]; unreadable: FoundSourceDocument[] }> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A document that won't download is unreadable: a copy is searched for elsewhere, and a required part never found is recorded as not downloaded.
  const results = await Promise.allSettled(
    documents.map((document) => storeSource({ analytics, document, language, topic })),
  );

  const stored = await keepReadableSourcesStep(
    results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
  );

  const readable = new Set(stored.map((source) => source.sourceId));

  const unreadable = documents.filter((_document, index) => {
    const result = results[index];
    return result?.status !== "fulfilled" || !readable.has(result.value.sourceId);
  });

  return { stored, unreadable };
}

type Typed = Pick<StoredSource, "documentType">;

/** The notice's tables and content list, without which a reading misses counts, weights or topics. */
const REQUIRED_ANNEXES: ReadonlySet<StoredSource["documentType"]> = new Set(["annex", "syllabus"]);

function isNotice(source: Typed): boolean {
  return source.documentType === "notice";
}

/** The notice, unless another notice was read, and its required annexes, none of which downloaded. */
function listLostParts({
  stored,
  topic,
  unreadable,
}: {
  stored: StoredSource[];
  topic: SourceTopic;
  unreadable: FoundSourceDocument[];
}): FoundSourceDocument[] {
  if (topic !== "exam") {
    return [];
  }

  const hasNotice = stored.some((source) => isNotice(source));

  return unreadable.filter((document) =>
    isNotice(document) ? !hasNotice : REQUIRED_ANNEXES.has(document.documentType),
  );
}

function countType({ documentType }: Typed, documents: readonly Typed[]): number {
  return documents.filter((document) => document.documentType === documentType).length;
}

/** A lost part counts as copied when copies of its type cover every lost part of that type. */
function listNotCopied({
  copies,
  lost,
}: {
  copies: Typed[];
  lost: FoundSourceDocument[];
}): FoundSourceDocument[] {
  return lost.filter((document) => countType(document, copies) < countType(document, lost));
}

/** Some boards' sites refuse every download (Vunesp's answer 403), so copies are read from other sites. */
async function storeCopies({
  analytics,
  lost,
  plan,
  searchAnalytics,
  serviceTier,
  topic,
}: {
  analytics: ResearchAnalytics;
  lost: FoundSourceDocument[];
  plan: ExamResearchPlan | SourceResearchPlan;
  searchAnalytics: ResearchAnalytics;
  serviceTier?: ServiceTier;
  topic: SourceTopic;
}): Promise<StoredSource[]> {
  if (lost.length === 0) {
    return [];
  }

  const search = await findSourcesStep({
    analytics: searchAnalytics,
    plan,
    serviceTier,
    topic,
    unreadable: lost.map((document) => document.url),
  }).catch(async (error: unknown) => {
    await reportFromWorkflow("Searching for copies of a source failed", { error });
    return null;
  });

  if (!search || search.documents.length === 0) {
    return [];
  }

  const copies = await storeDocuments({
    analytics,
    documents: search.documents,
    language: plan.language,
    topic,
  });

  return copies.stored;
}

function withNotice({
  documents,
  noticeUrl,
  plan,
}: {
  documents: FoundSourceDocument[];
  noticeUrl: string;
  plan: Pick<ExamResearchPlan, "name">;
}): FoundSourceDocument[] {
  return [
    {
      documentType: "notice",
      kind: "official",
      publisher: null,
      reason: "",
      title: plan.name,
      url: noticeUrl,
    },
    ...documents.filter((document) => !isNotice(document) && document.url !== noticeUrl),
  ];
}

/**
 * `board` runs the edition the found documents are for; null outside exams or when they don't say.
 * `notDownloaded` holds the addresses of the notice's required parts that couldn't be read or copied.
 */
export async function findAndStoreSources({
  analytics,
  noticeUrl = null,
  personalPlan = false,
  plan,
  requireOfficial,
  serviceTier,
  topic,
}: {
  analytics: ResearchAnalytics;
  /** The exam's notice as staff gave it, read in place of any the search finds. */
  noticeUrl?: string | null;
  personalPlan?: boolean;
  plan: ExamResearchPlan | SourceResearchPlan;
  requireOfficial: boolean;
  serviceTier?: ServiceTier;
  topic: SourceTopic;
}): Promise<{ board: string | null; notDownloaded: string[]; sourceIds: string[] }> {
  const searchAnalytics = toPlanAnalytics({ analytics, personal: personalPlan });
  const searched = await findSourcesStep({ analytics: searchAnalytics, plan, serviceTier, topic });

  const found = noticeUrl
    ? { ...searched, documents: withNotice({ documents: searched.documents, noticeUrl, plan }) }
    : searched;

  const { stored, unreadable } = await storeDocuments({
    analytics,
    documents: found.documents,
    language: plan.language,
    topic,
  });

  const hasOfficial = found.documents.some((document) => document.kind === "official");

  if (requireOfficial && !hasOfficial) {
    return { board: null, notDownloaded: [], sourceIds: [] };
  }

  const lost = listLostParts({ stored, topic, unreadable });
  const copies = await storeCopies({ analytics, lost, plan, searchAnalytics, serviceTier, topic });
  const notDownloaded = listNotCopied({ copies, lost }).map((document) => document.url);

  // A notice's corrections and annexes read without it would stand in for the whole notice.
  if (
    found.documents.some((document) => isNotice(document)) &&
    ![...stored, ...copies].some((source) => isNotice(source))
  ) {
    return { board: found.board, notDownloaded, sourceIds: [] };
  }

  const readable =
    requireOfficial && !stored.some((source) => source.kind === "official")
      ? copies
      : [...stored, ...copies];

  // The reading takes the first document as the notice whose hash the blueprint keeps.
  const sourceIds = readable
    .toSorted((first, second) => Number(isNotice(second)) - Number(isNotice(first)))
    .map((source) => source.sourceId);

  return { board: found.board, notDownloaded, sourceIds: [...new Set(sourceIds)] };
}

async function findTopicSources({
  analytics,
  personalPlan,
  plan,
  topic,
}: {
  analytics: ResearchAnalytics;
  personalPlan: boolean;
  plan: SourceResearchPlan;
  topic: ResearchSourceTopic;
}): Promise<string[]> {
  const stored = await findStoredSourcesStep({ plan, topic });

  if (stored.length > 0 || plan.queries.length === 0) {
    return stored;
  }

  const search = await planSharedSourceSearchStep({
    analytics: toPlanAnalytics({ analytics, personal: personalPlan }),
    country: plan.country,
    language: plan.language,
    name: plan.name,
    topic,
  });

  if (search.queries.length === 0) {
    return [];
  }

  const found = await findAndStoreSources({
    analytics,
    personalPlan,
    plan: search,
    requireOfficial: false,
    topic,
  });

  return found.sourceIds;
}

function toNothingFound(topic: ResearchSourceTopic): ResearchResult {
  return topic === "syllabus"
    ? { examBlueprintId: null, sourceIds: [], status: "ready" }
    : { reason: "noOfficialSource", status: "needsUpload" };
}

export async function researchSources({
  analytics,
  goal,
  plan,
  topic,
  uploads,
}: ResearchContext<SourceResearchPlan> & { topic: ResearchSourceTopic }): Promise<ResearchResult> {
  const sourceIds =
    uploads.length > 0
      ? uploads
      : await findTopicSources({ analytics, personalPlan: goal.planPersonal, plan, topic });

  if (sourceIds.length === 0) {
    return toNothingFound(topic);
  }

  await linkGoalToSourcesStep({ goalId: goal.id, sourceIds });

  // Uploads never change.
  if (uploads.length === 0 && hasOwnFreshnessChecks(topic)) {
    await scheduleFreshnessChecksStep(
      sourceIds.map((sourceId) => ({ kind: "source" as const, sourceId })),
    );
  }

  return { examBlueprintId: null, sourceIds, status: "ready" };
}
