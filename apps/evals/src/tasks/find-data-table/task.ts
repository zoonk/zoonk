import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindDataTableParams,
  type FoundDataTable,
  findDataTable,
} from "@zoonk/ai/tasks/data-tables/find-data-table";
import { acceptsFoundDataTable } from "@zoonk/core/library/data-tables/load-data-table-artifact";
import { READ_TABLE_CASES } from "../read-data-table/test-cases";

type FoundOutput = Awaited<ReturnType<typeof findDataTable>>["data"];
type AddressEvidence = { artifactHints: string[]; pageHints: string[] };
type SearchExpectation = { alternatives: AddressEvidence[] };

const EXPECTED: Readonly<Record<string, SearchExpectation>> = {
  "en-statcan-categories": {
    alternatives: [{ artifactHints: ["/sgc/2021/introduction"], pageHints: ["/sgc/2021/"] }],
  },
  "en-world-bank-life-expectancy": {
    alternatives: [
      { artifactHints: ["/v2/country/", "sp.dyn.le00.in", "2022"], pageHints: ["sp.dyn.le00.in"] },
    ],
  },
  "fr-insee-regions": { alternatives: [{ artifactHints: ["8290644"], pageHints: [] }] },
  "pt-censo-2022-regions": {
    alternatives: [
      { artifactHints: ["10091", "2022", "2513"], pageHints: ["10091"] },
      {
        artifactHints: ["/values/t/9543/", "2022", "n2/all"],
        pageHints: ["/tabela/descricao/9543"],
      },
      {
        artifactHints: ["/values/t/9543/", "2022", "/g/44"],
        pageHints: ["/tabela/descricao/9543"],
      },
    ],
  },
};

const testCases = READ_TABLE_CASES.flatMap((entry) => {
  const expected = EXPECTED[entry.id];

  return expected
    ? [
        {
          expectations: entry.expectations,
          expected,
          id: entry.id,
          language: entry.language,
          userInput: { request: entry.userInput.request },
        },
      ]
    : [];
});

function matchesAddress(candidate: FoundDataTable, expected: AddressEvidence) {
  return (
    expected.artifactHints.every((hint) => candidate.artifactUrl.toLowerCase().includes(hint)) &&
    expected.pageHints.every((hint) => candidate.pageUrl?.toLowerCase().includes(hint))
  );
}

const score: TaskScorer<SearchExpectation> = ({ output, testCase }) => {
  const found = JSON.parse(output) as FoundOutput;
  const { request } = testCase.userInput as unknown as FindDataTableParams;
  const { expected } = testCase;

  const pass = Boolean(
    expected &&
    found.searchCalls > 0 &&
    found.tables.some(
      (candidate) =>
        acceptsFoundDataTable({ candidate, request }) &&
        expected.alternatives.some((alternative) => matchesAddress(candidate, alternative)),
    ),
  );

  return createFixedScore({
    conclusion: pass
      ? "Found the artifact and official caption evidence"
      : `Found: ${found.tables.map(({ artifactUrl }) => artifactUrl).join(", ") || "none"}`,
    score: pass ? 10 : 6,
  });
};

export const findDataTableTask: Task<FindDataTableParams, FoundOutput, SearchExpectation> = {
  description:
    "Find the publisher's downloadable table and its official metadata using real search",
  generate: findDataTable,
  id: "find-data-table",
  name: "Find official data tables",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code fetches the addresses and checks for publisher cells and caption evidence",
    reason: "A missed authoritative artifact loses the data for every lesson naming it",
    waits: "Lessons and sets prepared ahead",
  },
  score,
  testCases,
};
