import { createFixedScore } from "@/lib/score";
import { getBaseTestCaseId } from "@/lib/test-case-runs";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindOfficialSourcesParams,
  findOfficialSources,
} from "@zoonk/ai/tasks/research/find-official-sources";
import { fetchDocument } from "@zoonk/core/library/sources/fetch-document";
import { isFileNameTitle } from "@zoonk/core/library/sources/file-name-title";
import { hashDocument, parseDocument } from "@zoonk/core/library/sources/parse-document";
import { readPage } from "@zoonk/core/library/sources/read-page";
import { namesMatchAcrossSpellings } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";
import { TEST_CASES } from "./test-cases";

export type FindOfficialSourcesInput = Omit<FindOfficialSourcesParams, "readPage">;

type SearchExpected = {
  board?: string;
  officialDomains: string[];
  /** Each group must occur together in one readable official document. */
  content: string[][];
  /** A law's text on at least this many official sites, since some refuse downloads. */
  minOfficialSites?: number;
  /** An older edition's marks: one listed before the current edition gets stored instead of it. */
  staleHints?: string[];
  /** A guideline names its edition, in its title or beside it, so a replacement notice tells editions apart. */
  edition?: string;
};

type CopyExpected = {
  copies: { contentHints: string[]; refusingSites: string[] };
  noticeHints: [];
  officialDomains: [];
};

export type FindOfficialSourcesExpected = SearchExpected | CopyExpected;

type Score = { conclusion: string; score: number };

type Evidence = { url: string; finalUrl: string; hash: string; passages: string[] };

type FoundOutput = {
  evidence?: Evidence[];
  board: string | null;
  documents: { edition?: string | null; kind: string; title: string; url: string }[];
  officialFound: boolean;
  searchCalls: number;
};

function parseOutput(output: string): FoundOutput | null {
  try {
    return JSON.parse(output) as FoundOutput;
  } catch {
    return null;
  }
}

function isOnDomain({ domains, url }: { domains: string[]; url: string }): boolean {
  const hostname = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./u, "") : "";
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/** What names a document's edition: its address, title and the edition the finder read in it. */
function namesHint(document: FoundOutput["documents"][number], hint: string): boolean {
  return [document.url, document.title, document.edition ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(hint.toLowerCase());
}

function findBoardMiss({
  expected,
  found,
}: {
  expected: SearchExpected;
  found: FoundOutput;
}): string | null {
  if (!expected.board || (found.board && namesMatchAcrossSpellings(found.board, expected.board))) {
    return null;
  }

  return `Named ${found.board ?? "no board"} instead of ${expected.board}`;
}

function findStaleFirst({
  current,
  expected,
  official,
}: {
  current: FoundOutput["documents"];
  expected: SearchExpected;
  official: FoundOutput["documents"];
}): string | null {
  const firstCurrent = current[0] ? official.indexOf(current[0]) : official.length;

  const stale = official
    .slice(0, firstCurrent)
    .find((document) => (expected.staleHints ?? []).some((hint) => namesHint(document, hint)));

  return stale?.url ?? null;
}

function countSites(documents: FoundOutput["documents"]): number {
  return new Set(
    documents.map((document) =>
      URL.canParse(document.url) ? new URL(document.url).hostname.replace(/^www\d*\./u, "") : "",
    ),
  ).size;
}

async function readDocument(url: string) {
  try {
    const fetched = await fetchDocument(url);

    const parsed = await parseDocument({
      bytes: fetched.bytes,
      charset: fetched.charset,
      contentType: fetched.contentType,
    });

    return parsed.text
      ? {
          finalUrl: fetched.url,
          hash: hashDocument({ bytes: fetched.bytes, text: parsed.text }),
          text: normalizeString(parsed.text),
        }
      : null;
  } catch {
    return null;
  }
}

async function scoreCopies({
  copies,
  found,
}: {
  copies: CopyExpected["copies"];
  found: FoundOutput;
}): Promise<Score> {
  const refused = found.documents.filter((document) =>
    isOnDomain({ domains: copies.refusingSites, url: document.url }),
  );

  const others = found.documents.filter((document) => !refused.includes(document));
  const texts = await Promise.all(others.map((document) => readDocument(document.url)));
  const readable = texts.flatMap((doc) => (doc ? [doc.text] : []));

  const complete = readable.some((text) =>
    copies.contentHints.every((hint) => text.includes(normalizeString(hint))),
  );

  const penalty = refused.length > 0 ? 1 : 0;
  const refusedNote = penalty > 0 ? `; ${refused.length} on a site that refused the originals` : "";

  if (complete) {
    return {
      conclusion: `A downloadable copy states the notice's content${refusedNote}`,
      score: 10 - penalty,
    };
  }

  if (readable.length > 0) {
    return {
      conclusion: `Copies download, but none states ${copies.contentHints.join(", ")}${refusedNote}`,
      score: 8 - penalty,
    };
  }

  return {
    conclusion: others.length > 0 ? "No copy downloads" : "No copy found",
    score: others.length > 0 ? 7 : 6,
  };
}

async function collectEvidence({
  documents,
  expected,
}: {
  documents: FoundOutput["documents"];
  expected: SearchExpected;
}): Promise<Evidence[]> {
  const urls = [...new Set(documents.map((doc) => doc.url))].filter((url) =>
    isOnDomain({ domains: expected.officialDomains, url }),
  );

  const terms = [...new Set(expected.content.flat().map((term) => normalizeString(term)))];

  const evidence = await Promise.all(
    urls.map(async (url) => {
      const read = await readDocument(url);

      if (!read || !isOnDomain({ domains: expected.officialDomains, url: read.finalUrl })) {
        return null;
      }

      const passages = terms.flatMap((term) => {
        const index = read.text.indexOf(term);

        return index === -1
          ? []
          : [read.text.slice(Math.max(index - 40, 0), index + term.length + 40)];
      });

      return { finalUrl: read.finalUrl, hash: read.hash, passages, url };
    }),
  );

  return evidence.filter((item) => item !== null);
}

function scoreSearch({
  expected,
  found,
}: {
  expected: FindOfficialSourcesExpected;
  found: FoundOutput;
}): Score | Promise<Score> {
  if ("copies" in expected) {
    return scoreCopies({ copies: expected.copies, found });
  }

  const official = found.documents.filter((document) =>
    isOnDomain({ domains: expected.officialDomains, url: document.url }),
  );

  if (official.length === 0) {
    return {
      conclusion: found.documents.length > 0 ? "Only secondary sources" : "Nothing found",
      score: found.documents.length > 0 ? 7 : 6,
    };
  }

  if (!found.evidence) {
    return { conclusion: "No document text recorded. Coverage unverified.", score: 8 };
  }

  const verified = official.flatMap((document) => {
    const evidence = found.evidence?.find(
      (entry) =>
        entry.url === document.url &&
        isOnDomain({ domains: expected.officialDomains, url: entry.finalUrl }),
    );

    return evidence ? [{ document, evidence }] : [];
  });

  const matches = expected.content.map((terms) =>
    verified.filter(({ evidence }) =>
      terms.every((term) =>
        evidence.passages.some((passage) => passage.includes(normalizeString(term))),
      ),
    ),
  );

  const missing = expected.content.filter((_, index) => !matches[index]?.length);
  const current = (matches[0] ?? []).map(({ document }) => document);
  const staleFirst = findStaleFirst({ current, expected, official });
  const boardMiss = findBoardMiss({ expected, found });

  const sites = countSites(
    (matches[0] ?? []).map(({ document, evidence }) => ({ ...document, url: evidence.finalUrl })),
  );

  const edition = expected.edition;

  const namedEdition =
    !edition ||
    current.some((document) => `${document.title} ${document.edition ?? ""}`.includes(edition));

  const gaps = [
    ...missing.map((terms) => `No official text for ${terms.join(" + ")}`),
    boardMiss,
    sites < (expected.minOfficialSites ?? 0) && `The text on ${sites} official site(s)`,
    staleFirst && `An older edition comes first: ${staleFirst}`,
    !namedEdition && "No current document names its edition",
  ].filter(Boolean);

  const coverage = `Read ${verified.length}/${official.length} official documents. Verified ${matches.length - missing.length}/${matches.length} content checks.`;
  return { conclusion: [coverage, ...gaps].join(" "), score: gaps.length === 0 ? 10 : 8 };
}

/** Learners see a source's title in citations, and statute drills match a law by it. */
function scoreTitles({ found, scored }: { found: FoundOutput; scored: Score }): Score {
  const fileNames = found.documents.flatMap((document) =>
    isFileNameTitle(document) ? [document.title] : [],
  );

  if (fileNames.length === 0) {
    return scored;
  }

  const titleGap = `Titled with a file name: ${fileNames.join(", ")}`;

  return {
    conclusion: scored.conclusion === "None" ? titleGap : `${scored.conclusion}; ${titleGap}`,
    score: Math.min(scored.score, 8),
  };
}

const scoreFoundSources: TaskScorer<FindOfficialSourcesExpected> = async ({ output, testCase }) => {
  const found = parseOutput(output);
  const expected = testCase.expected;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  const scored = await scoreSearch({ expected, found });

  return createFixedScore(scoreTitles({ found, scored }));
};

export const findOfficialSourcesTask: Task<
  FindOfficialSourcesInput,
  FoundOutput,
  FindOfficialSourcesExpected
> = {
  description:
    "Find an exam's current official notice with each search tool (gateway Exa, Parallel, Perplexity, or the model's own), and a big subject's reference syllabi with the production tool",
  generate: async (input) => {
    const result = await findOfficialSources({ ...input, readPage });

    const expected = TEST_CASES.find(
      (item) => item.id === getBaseTestCaseId(input.runId),
    )?.expected;

    if (!expected || "copies" in expected) {
      return result;
    }

    return {
      ...result,
      withEvidence: async () => ({
        ...result.data,
        evidence: await collectEvidence({ documents: result.data.documents, expected }),
      }),
    };
  },
  id: "find-official-sources",
  name: "Find official sources",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code: the documents the research reads",
    reason: "A missed official page loses facts for every learner of the exam",
    waits: "Set by the caller",
  },
  score: scoreFoundSources,
  testCases: TEST_CASES,
};
