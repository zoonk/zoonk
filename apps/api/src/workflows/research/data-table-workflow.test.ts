import { randomUUID } from "node:crypto";
import { findDataTable } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { readDataTable } from "@zoonk/ai/tasks/data-tables/read-data-table";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { readDataTableLookup } from "@zoonk/core/library/data-tables/data-table-lookups";
import { prisma } from "@zoonk/db";
import { Response as DocumentResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { startOnce, waitForRun } from "../_shared/run-token";
import { taskResult } from "../_test-utils/recorded-outputs";
import { dataTableWorkflow, findDataTablesForWriter } from "./data-table-workflow";

vi.mock("../_shared/run-token", { spy: true });
vi.mock("@zoonk/ai/tasks/data-tables/find-data-table", { spy: true });
vi.mock("@zoonk/ai/tasks/data-tables/read-data-table", { spy: true });
vi.mock("@zoonk/ai/tasks/research/check-cited-facts", { spy: true });

const TITLE = "Annual literacy by region";
const PUBLICATION = "Demographic Census";

function lookup() {
  const id = randomUUID();

  return {
    candidate: {
      artifactUrl: `https://api.census.gov/data/${id}`,
      official: true,
      pageUrl: `https://census.gov/tables/${id}`,
      reason: "Publisher's census table",
      title: TITLE,
    },
    request: {
      country: "US",
      geography: "Regions",
      language: "en",
      measure: "Literacy rate",
      officialDomains: ["census.gov"],
      period: "2022",
      population: "Residents aged 15 or older",
      publication: `${PUBLICATION} ${id}`,
      publisher: "Census Bureau",
      queries: [`literacy by region ${id}`],
    },
  };
}

function serve(
  { candidate, request }: ReturnType<typeof lookup>,
  publication = request.publication,
) {
  const result = taskResult({
    categorical: false,
    columnHeaderRows: [0],
    found: true,
    geography: request.geography,
    measure: request.measure,
    observations: [
      { column: 1, row: 1 },
      { column: 1, row: 2 },
    ],
    passages: {
      period: "Reference year: 2022",
      population: request.population,
      publication: request.publication,
      table: TITLE,
    },
    period: request.period,
    population: request.population,
    publication: request.publication,
    rowHeaderColumns: [0],
    table: 0,
    title: TITLE,
    unit: "%",
    url: candidate.pageUrl,
  });

  vi.mocked(findDataTable).mockResolvedValue(taskResult({ searchCalls: 1, tables: [candidate] }));

  vi.mocked(readDataTable).mockResolvedValue({
    ...result,
    provenance: { ...result.provenance, model: "google/gemini-3.8-flash" },
  });

  vi.mocked(checkCitedFacts).mockResolvedValue(taskResult({ supportedIds: ["data-table"] }));

  vi.mocked(fetch).mockImplementation(async (url) =>
    url === candidate.artifactUrl
      ? new DocumentResponse('[["Region","Literacy rate (%)"],["North",75.4],["South",82.3]]', {
          headers: { "content-type": "application/json" },
        })
      : new DocumentResponse(
          `${TITLE}\n${publication}\nReference year: 2022\n${request.population}\n`,
          { headers: { "content-type": "text/plain" } },
        ),
  );
}

describe(dataTableWorkflow, () => {
  it("stores an artifact and its metadata, checks with another provider, and reuses the saved table", async () => {
    const { candidate, request } = lookup();
    serve({ candidate, request });

    await dataTableWorkflow({ privateInput: false, request });
    await dataTableWorkflow({ privateInput: false, request });

    const saved = await readDataTableLookup(request);

    expect(saved.table).toMatchObject({
      observations: [
        { printed: "75.4", row: "North", value: 75.4 },
        { printed: "82.3", row: "South", value: 82.3 },
      ],
      url: candidate.pageUrl,
    });

    await expect(
      prisma.source.count({ where: { url: { in: [candidate.artifactUrl, candidate.pageUrl] } } }),
    ).resolves.toBe(2);

    expect(findDataTable).toHaveBeenCalledOnce();

    expect(checkCitedFacts).toHaveBeenCalledWith(
      expect.objectContaining({
        fallbackModels: ["anthropic/claude-haiku-5.5"],
        model: "openai/gpt-6-luna",
      }),
    );
  });

  it("records a timed miss before the checker when the official metadata names another publication", async () => {
    const { candidate, request } = lookup();
    serve({ candidate, request }, "Household survey");

    await dataTableWorkflow({ privateInput: false, request });

    await expect(readDataTableLookup(request)).resolves.toStrictEqual({ fresh: true, table: null });
    expect(checkCitedFacts).not.toHaveBeenCalled();
  });
});

describe(findDataTablesForWriter, () => {
  it("starts one missing lookup without waiting when a learner is waiting", async () => {
    const { request } = lookup();
    vi.mocked(startOnce).mockResolvedValue("data-table-lookup-run");

    const tables = await findDataTablesForWriter({
      cachedOnly: true,
      privateInput: false,
      requests: [request, request],
    });

    expect(tables).toStrictEqual([]);
    expect(startOnce).toHaveBeenCalledOnce();
    expect(waitForRun).not.toHaveBeenCalled();
  });
});
