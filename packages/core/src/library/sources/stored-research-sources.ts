import "server-only";
import {
  LIBRARY_IDENTITY_MIN_PROBABILITY,
  decideLibraryIdentity,
} from "@zoonk/ai/tasks/identity/library-identity-decision";
import {
  type LibraryIdentityCandidate,
  type LibraryIdentitySubject,
} from "@zoonk/ai/tasks/identity/library-identity-subject";
import { queryRows, sql } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { SOURCE_DOCUMENT } from "../identity/_utils/search-documents";
import { findRankedIds, orderByIds, toTextSearch } from "../identity/_utils/text-search-sql";
import { READABLE_SOURCE_FILTER } from "./_utils/readable-sources";
import { splitLawArticles } from "./law-articles";
import { toSourceTitle } from "./source-contract";

export type ResearchSourceTopic = "guideline" | "regulation" | "syllabus";

export type ReplacedEdition = { opening: string | null; title: string };

export type StoredSourcesRequest = {
  /** ISO 3166-1 alpha-2, or `ANY_COUNTRY` when any country fits (a product, most syllabi). */
  country: string;
  language: string;
  name: string;
  publisher: string | null;
  searchTerms: readonly string[];
  topic: ResearchSourceTopic;
  /** Only a newer edition of this one is wanted, never this one again. */
  replaces?: { edition: ReplacedEdition; sourceId: string };
};

const NO_SOURCE = "00000000-0000-0000-0000-000000000000";

const MAX_REUSED_SOURCES = 4;

const WANTED_DOCUMENTS: Record<ResearchSourceTopic, string> = {
  guideline:
    "This health body's own guideline, committee opinion or recommendation on this subject, as it publishes it, which it hasn't marked as retired, withdrawn or replaced. A news story, a summary, an abstract or a page that only links to it is not it",
  regulation: "The current official text of this law or regulation",
  syllabus: "A course syllabus or official curriculum that lists this subject's topics",
};

function describeReplacedEdition(edition: ReplacedEdition): string {
  const opening = edition.opening ? ` It opens: "${edition.opening}"` : "";

  return ` Only a newer edition from the same body on the same subject, which replaces the stored one, matches; the stored edition itself or an older one never does. The stored edition is "${edition.title}".${opening}`;
}

function describeWantedDocument({ country, replaces, topic }: StoredSourcesRequest): string {
  const place = country === ANY_COUNTRY ? "" : ` (country: ${country})`;
  const replaced = replaces ? describeReplacedEdition(replaces.edition) : "";

  return `${WANTED_DOCUMENTS[topic]}${place}.${replaced}`;
}

/** Enough for the judge to tell a law's text from an index page, an older edition or another law. */
const OPENING_CHARACTERS = 1500;

/** A law's title and preamble come just before its first article; site menus come before them. */
const BEFORE_FIRST_ARTICLE = 1000;

/** Where a page's first article is looked for: past any site's menus, short of a whole law. */
const LEAD_CHARACTERS = 20_000;

/** `length` is null for a document that stored no text, such as a PDF models read as a file. */
export type ResearchSourceCandidate = LibraryIdentityCandidate & {
  length: number | null;
  readVersion: number;
  replacedById: string | null;
  url: string | null;
};

function toOpening(lead: string | null): string | null {
  if (!lead) {
    return null;
  }

  const [firstArticle] = splitLawArticles(lead);
  const articleStart = firstArticle ? lead.indexOf(firstArticle.text) : 0;
  const start = Math.max(0, articleStart - BEFORE_FIRST_ARTICLE);

  return (
    lead
      .slice(start, start + OPENING_CHARACTERS)
      .replaceAll(/\s+/gu, " ")
      .trim() || null
  );
}

/** Internal workflow bridge: the sources are public research documents. */
export async function loadResearchSourceCandidates(
  ids: readonly string[],
): Promise<ResearchSourceCandidate[]> {
  if (ids.length === 0) {
    return [];
  }

  const rows = await queryRows(
    sql`
    SELECT s.id, s.title, s.publisher, s.url, s.structure,
      char_length(s.extracted_text)::int AS length,
      s.read_version AS "readVersion",
      s.replaced_by_id AS "replacedById",
      left(s.extracted_text, ${LEAD_CHARACTERS}) AS lead
    FROM sources s
    WHERE s.id = ANY(${ids}::uuid[])`,
    {
      id: "pg/text@1",
      lead: { codecId: "pg/text@1", nullable: true },
      length: { codecId: "pg/int4@1", nullable: true },
      publisher: { codecId: "pg/text@1", nullable: true },
      readVersion: "pg/int4@1",
      replacedById: { codecId: "pg/text@1", nullable: true },
      structure: { codecId: "pg/jsonb@1", nullable: true },
      title: "pg/text@1",
      url: { codecId: "pg/text@1", nullable: true },
    },
  );

  return orderByIds(ids, rows).map((row) => ({
    id: row.id,
    item: {
      opening: toOpening(row.lead),
      publisher: row.publisher,
      title: toSourceTitle(row),
      url: row.url,
    },
    length: row.length,
    readVersion: row.readVersion,
    replacedById: row.replacedById,
    url: row.url,
  }));
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function searchStoredResearchSources(
  request: StoredSourcesRequest,
): Promise<string[]> {
  const search = toTextSearch({
    language: request.language,
    terms: [request.name, ...request.searchTerms],
  });

  if (!search) {
    return [];
  }

  return findRankedIds({
    document: SOURCE_DOCUMENT,
    filters: sql`s.language = ${search.language}
      AND s.organization_id IS NULL
      AND s.visibility = 'public'
      AND s.kind = 'official'
      AND s.structure->>'topic' = ${request.topic}
      AND s.replaced_by_id IS NULL
      AND s.id <> ${request.replaces?.sourceId ?? NO_SOURCE}::uuid
      AND s.valid_until > ${new Date()}
      AND ${READABLE_SOURCE_FILTER}`,
    search,
  });
}

/** The candidates the judge reuses for the request, in their order; no call for none. */
export async function judgeResearchSources({
  candidates,
  request,
}: {
  candidates: readonly LibraryIdentityCandidate[];
  request: StoredSourcesRequest;
}): Promise<string[]> {
  if (candidates.length === 0) {
    return [];
  }

  const subject: LibraryIdentitySubject = {
    goal: request.name,
    item: {
      description: describeWantedDocument(request),
      publisher: request.publisher,
      title: request.name,
    },
    kind: "researchSource",
    language: request.language,
  };

  const { verdicts } = await decideLibraryIdentity({
    candidates: candidates.map(({ id, item }) => ({ id, item })),
    subject,
  });

  const reusable = new Set(
    verdicts
      .filter((verdict) => verdict.probability >= LIBRARY_IDENTITY_MIN_PROBABILITY)
      .map((verdict) => verdict.id),
  );

  return candidates.filter((candidate) => reusable.has(candidate.id)).map(({ id }) => id);
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function findStoredResearchSources(request: StoredSourcesRequest): Promise<string[]> {
  const candidates = await loadResearchSourceCandidates(await searchStoredResearchSources(request));
  const reusable = await judgeResearchSources({ candidates, request });

  return reusable.slice(0, MAX_REUSED_SOURCES);
}
