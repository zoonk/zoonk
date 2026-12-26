import "server-only";
import {
  type LibraryIdentityVerdict,
  decideLibraryIdentity,
} from "@zoonk/ai/tasks/identity/library-identity-decision";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type SearchTermsParams } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type IdentityKindSearch, type LibraryIdentityRequest } from "./_utils/identity-requests";
import { toTextSearch } from "./_utils/text-search-sql";
import { getChapterIdentitySearch, loadChapterCandidates } from "./kinds/chapter-identity";
import { getCourseIdentitySearch, loadCourseCandidates } from "./kinds/course-identity";
import { getLessonIdentitySearch, loadLessonCandidates } from "./kinds/lesson-identity";
import { getMindMapIdentitySearch, loadMindMapCandidates } from "./kinds/mind-map-identity";
import { getProblemIdentitySearch, loadProblemCandidates } from "./kinds/problem-identity";
import { getSkillIdentitySearch, loadSkillCandidates } from "./kinds/skill-identity";
import { getSourceIdentitySearch, loadSourceCandidates } from "./kinds/source-identity";
import { resolvePreparedIdentities } from "./resolve-prepared-identities";
import { writeTermBatch } from "./write-search-terms";

export type LibraryIdentityResolution =
  | {
      kind: "existing";
      id: string;
      match: "exact" | "search";
      probability: number | null;
      verdicts: LibraryIdentityVerdict[];
    }
  | {
      kind: "generate";
      identityKey: string;
      searchTerms: string[];
      verdicts: LibraryIdentityVerdict[];
    };

function getIdentitySearch(request: LibraryIdentityRequest): IdentityKindSearch {
  switch (request.kind) {
    case "chapter":
      return getChapterIdentitySearch(request);
    case "course":
      return getCourseIdentitySearch(request);
    case "lesson":
      return getLessonIdentitySearch(request);
    case "mindMap":
      return getMindMapIdentitySearch(request);
    case "problem":
      return getProblemIdentitySearch(request);
    case "skill":
      return getSkillIdentitySearch(request);
    case "source":
      return getSourceIdentitySearch(request);
    default:
      throw new Error("Unknown Library identity kind.");
  }
}

const CANDIDATE_LOADERS: Record<
  LibraryIdentityRequest["kind"],
  (ids: readonly string[]) => Promise<LibraryIdentityCandidate[]>
> = {
  chapter: loadChapterCandidates,
  course: loadCourseCandidates,
  lesson: loadLessonCandidates,
  mindMap: loadMindMapCandidates,
  problem: loadProblemCandidates,
  skill: loadSkillCandidates,
  source: loadSourceCandidates,
};

type IdentityAnalytics = SearchTermsParams["analytics"];
type IdentityTier = SearchTermsParams["serviceTier"];

async function findCandidateIds({
  search,
  terms,
}: {
  search: IdentityKindSearch;
  terms: readonly string[];
}): Promise<{ ids: string[]; searchTerms: string[] }> {
  const searchTerms = [...search.baseTerms, ...terms];
  const textSearch = toTextSearch({ language: search.aiSubject.language, terms: searchTerms });
  const ids = textSearch ? await search.findCandidateIds(textSearch) : [];

  return { ids, searchTerms };
}

async function loadCandidates(
  searched: readonly { ids: readonly string[]; kind: LibraryIdentityRequest["kind"] }[],
): Promise<Map<string, LibraryIdentityCandidate>> {
  const kinds = [...new Set(searched.map((entry) => entry.kind))];

  const found = kinds
    .map((kind) => ({
      ids: [
        ...new Set(searched.filter((entry) => entry.kind === kind).flatMap((entry) => entry.ids)),
      ],
      kind,
    }))
    .filter(({ ids }) => ids.length > 0);

  const loaded = await Promise.all(found.map(({ ids, kind }) => CANDIDATE_LOADERS[kind](ids)));

  return new Map(loaded.flat().map((candidate) => [candidate.id, candidate]));
}

export async function decideIdentity({
  analytics,
  candidates,
  search,
  searchTerms,
}: {
  analytics?: IdentityAnalytics;
  candidates: readonly LibraryIdentityCandidate[];
  search: Pick<IdentityKindSearch, "identityKey" | "aiSubject">;
  searchTerms: string[];
}): Promise<LibraryIdentityResolution> {
  const { match, verdicts } = await decideLibraryIdentity({
    analytics,
    candidates: [...candidates],
    subject: search.aiSubject,
  });

  if (match) {
    const { id, probability } = match;
    return { id, kind: "existing", match: "search", probability, verdicts };
  }

  return { identityKey: search.identityKey, kind: "generate", searchTerms, verdicts };
}

type IdentityEntry = {
  exactId: string | null;
  index: number;
  request: LibraryIdentityRequest;
  search: IdentityKindSearch;
};

/** Two courses of a team can have different rules for the same thing, so none takes another's lesson. */
function isTeamsOwn(request: LibraryIdentityRequest): boolean {
  return (
    (request.kind === "lesson" && Boolean(request.course?.contentOwner.teamOnly)) ||
    (request.kind === "skill" && Boolean(request.teamId))
  );
}

function isSearched(entry: IdentityEntry): boolean {
  const { request } = entry;
  const isNewLesson = request.kind === "lesson" && request.newSkills === true;

  return !entry.exactId && !request.ownerId && !isNewLesson && !isTeamsOwn(request);
}

function resolveUnsearched(entry: IdentityEntry): LibraryIdentityResolution {
  if (entry.exactId) {
    return { id: entry.exactId, kind: "existing", match: "exact", probability: null, verdicts: [] };
  }

  return { identityKey: entry.search.identityKey, kind: "generate", searchTerms: [], verdicts: [] };
}

export type IdentityBatch = {
  analytics?: IdentityAnalytics;
  requests: readonly LibraryIdentityRequest[];
  searchTerms?: readonly (readonly string[])[];
  serviceTier?: IdentityTier;
};

export async function prepareLibraryIdentities({ requests, ...input }: IdentityBatch) {
  const entries = await Promise.all(
    requests.map(async (request, index): Promise<IdentityEntry> => {
      const search = getIdentitySearch(request);
      return { exactId: await search.findExact(), index, request, search };
    }),
  );

  const searching = entries.filter((entry) => isSearched(entry));

  return {
    analytics: input.analytics,
    known: entries.map((entry) => (isSearched(entry) ? null : resolveUnsearched(entry))),
    requests: searching.map((entry) => entry.request),
    searchTerms:
      input.searchTerms && searching.map((entry) => input.searchTerms?.[entry.index] ?? []),
    serviceTier: input.serviceTier,
    subjects: searching.map((entry) => entry.search.aiSubject),
  };
}

export async function findIdentityChoices({
  requests,
  terms,
}: {
  requests: readonly LibraryIdentityRequest[];
  terms: readonly (readonly string[])[];
}) {
  const searches = await Promise.all(
    requests.map(async (request, index) => {
      const search = getIdentitySearch(request);

      return {
        kind: request.kind,
        search: { aiSubject: search.aiSubject, identityKey: search.identityKey },
        ...(await findCandidateIds({ search, terms: terms[index] ?? [] })),
      };
    }),
  );

  const candidates = await loadCandidates(searches);

  return searches.map(({ ids, search, searchTerms }) => ({
    candidates: ids.flatMap((id) => candidates.get(id) ?? []),
    search,
    searchTerms,
  }));
}

export async function resolveLibraryIdentities(input: IdentityBatch) {
  return resolvePreparedIdentities(await prepareLibraryIdentities(input), {
    decide: decideIdentity,
    find: findIdentityChoices,
    write: writeTermBatch,
  });
}

export async function resolveLibraryIdentity({
  analytics,
  request,
  searchTerms,
  serviceTier,
}: {
  analytics?: IdentityAnalytics;
  request: LibraryIdentityRequest;
  searchTerms?: readonly string[];
  serviceTier?: IdentityTier;
}): Promise<LibraryIdentityResolution> {
  const [resolution] = await resolveLibraryIdentities({
    analytics,
    requests: [request],
    serviceTier,
    ...(searchTerms && { searchTerms: [searchTerms] }),
  });

  if (!resolution) {
    throw new Error("Library identity resolution returned no result.");
  }

  return resolution;
}
