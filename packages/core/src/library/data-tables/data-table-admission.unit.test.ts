import { type DataTableReading } from "@zoonk/ai/tasks/data-tables/read-data-table";
import { describe, expect, it } from "vitest";
import { acceptedDataTableFacts, prepareDataTableConfirmation } from "./confirm-data-table";
import { readDataGrids } from "./data-grids";
import { canLookUpDataTable, toDataTableKey } from "./data-table-request";
import { acceptsFoundDataTable } from "./load-data-table-artifact";
import { replayDataTable } from "./replay-data-table";

const request = {
  country: "BR",
  geography: "Grandes Regiões",
  language: "pt",
  measure: "Taxa de alfabetização",
  officialDomains: ["ibge.gov.br"],
  period: "2022",
  population: "Pessoas de 15 anos ou mais",
  publication: "Censo Demográfico 2022",
  publisher: "IBGE",
  queries: ["censo 2022 taxa de alfabetização grandes regiões"],
};

const ARTIFACT_URL = "https://apisidra.ibge.gov.br/values/t/10091/n2/all";
const PAGE_URL = "https://sidra.ibge.gov.br/tabela/10091";
const TABLE_TITLE = "Alfabetização nas Grandes Regiões";

const reading: DataTableReading = {
  categorical: false,
  columnHeaderRows: [0],
  found: true,
  geography: request.geography,
  measure: request.measure,
  observations: [
    { column: 1, row: 1 },
    { column: 1, row: 2 },
    { column: 1, row: 3 },
  ],
  passages: {
    period: "Período: 2022",
    population: "Pessoas de 15 anos ou mais",
    publication: "IBGE: Censo Demográfico",
    table: TABLE_TITLE,
  },
  period: request.period,
  population: request.population,
  publication: request.publication,
  rowHeaderColumns: [0],
  table: 0,
  title: TABLE_TITLE,
  unit: "%",
  url: PAGE_URL,
};

const source = { sourceHash: "frozen-source-hash", sourceId: "frozen-source" };

function document(text: string, contentType: string) {
  return { bytes: new TextEncoder().encode(text), contentType };
}

async function prepare(pageText: string) {
  const csv = "Região,Taxa de alfabetização (%)\nNorte,91.84\nNordeste,X\nSul,96.55";
  const tables = await readDataGrids(document(csv, "text/csv"));

  return prepareDataTableConfirmation({
    ...source,
    documents: [
      { role: "artifact", text: csv, url: ARTIFACT_URL },
      { role: "page", text: pageText, url: PAGE_URL },
    ],
    reading,
    request,
    tables,
  });
}

describe(prepareDataTableConfirmation, () => {
  it("keeps printed values and suppression and requires the independent checker", async () => {
    const prepared = await prepare(
      `Tabela 10091: ${TABLE_TITLE}\nIBGE: Censo Demográfico\nPessoas de 15 anos ou mais\nPeríodo: 2022`,
    );

    expect(
      prepared?.table.observations.map(({ printed, status, value }) => [printed, status, value]),
    ).toStrictEqual([
      ["91.84", "value", 91.84],
      ["X", "suppressed", null],
      ["96.55", "value", 96.55],
    ]);

    expect(prepared?.table.url).toBe(PAGE_URL);

    if (!prepared) {
      throw new Error("The official CSV and caption should be eligible for checking");
    }

    expect(acceptedDataTableFacts({ prepared, supportedIds: [] })).toBe(false);

    expect(
      acceptedDataTableFacts({ prepared, supportedIds: prepared.facts.map(({ id }) => id) }),
    ).toBe(true);
  });

  it("requires the census name in a fetched passage, even on the publisher's own site", async () => {
    await expect(
      prepare(
        `Tabela 7113: ${TABLE_TITLE}\nIBGE: PNAD Contínua\nPessoas de 15 anos ou mais\nPeríodo: 2022`,
      ),
    ).resolves.toBeNull();
  });

  it("requires the whole cited population and year", async () => {
    await expect(
      prepare(`${TABLE_TITLE}\nIBGE: Censo Demográfico\nPessoas de 10 anos ou mais\nPeríodo: 2022`),
    ).resolves.toBeNull();

    await expect(
      prepare(`${TABLE_TITLE}\nIBGE: Censo Demográfico\nPessoas de 15 anos ou mais\nPeríodo: 2010`),
    ).resolves.toBeNull();
  });
});

describe(readDataGrids, () => {
  it("replays spans by their printed coordinates and cannot take a value from a joined cell", async () => {
    const html = `<table><tr><th>Group</th><th>Rate</th></tr>
      <tr><td>A</td><td rowspan="2">12</td></tr><tr><td>B</td></tr>
      <tr><td><a href="#c"><span>C</span></a></td><td>23</td></tr><tr><td>D</td><td>29</td></tr></table>`;

    const grids = await readDataGrids(document(html, "text/html"));
    const result = replayDataTable({ grids, language: "en", selection: reading });

    expect(grids[0]?.rows[3]?.[0]?.printed).toBe("C");
    expect(result.table).toBeNull();

    expect(result.problems).toContain(
      "The cell at row 2, column 1 is merged with others, so its value can't be told apart",
    );
  });

  it("keeps categories as printed strings and keeps absent categories absent", async () => {
    const grids = await readDataGrids(
      document(
        '[["Region","Classification"],["West","Coastal"],["North",null],["East","Inland"]]',
        "application/json",
      ),
    );

    const result = replayDataTable({
      grids,
      language: "en",
      selection: { ...reading, categorical: true },
    });

    expect(
      result.table?.observations.map(({ printed, status, value }) => [printed, status, value]),
    ).toStrictEqual([
      ["Coastal", "value", null],
      ["", "missing", null],
      ["Inland", "value", null],
    ]);
  });

  it("abstains when the publisher supplies only prose", async () => {
    await expect(
      readDataGrids(document("North 12\nSouth 14", "text/plain")),
    ).resolves.toStrictEqual([]);
  });
});

describe(canLookUpDataTable, () => {
  it("shares casing and accent variants, while keeping population and period in the key", () => {
    expect(canLookUpDataTable(request)).toBe(true);

    expect(toDataTableKey({ ...request, publication: " CENSO DEMOGRAFICO, 2022 " })).toBe(
      toDataTableKey(request),
    );

    expect(toDataTableKey({ ...request, population: null })).not.toBe(toDataTableKey(request));
    expect(toDataTableKey({ ...request, period: "2023" })).not.toBe(toDataTableKey(request));
  });
});

describe(acceptsFoundDataTable, () => {
  it("allows official subdomains and requires the official mark and both addresses", () => {
    const candidate = {
      artifactUrl: ARTIFACT_URL,
      official: true,
      pageUrl: PAGE_URL,
      reason: "",
      title: TABLE_TITLE,
    };

    expect(acceptsFoundDataTable({ candidate, request })).toBe(true);

    expect(acceptsFoundDataTable({ candidate: { ...candidate, official: false }, request })).toBe(
      false,
    );

    expect(
      acceptsFoundDataTable({
        candidate: { ...candidate, pageUrl: "https://ibge.gov.br.example.com/10091" },
        request,
      }),
    ).toBe(false);
  });
});
