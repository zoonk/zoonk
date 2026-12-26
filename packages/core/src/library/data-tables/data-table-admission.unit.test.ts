import { type DataTableReading } from "@zoonk/ai/tasks/data-tables/read-data-table";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { acceptedDataTableFacts, prepareDataTableConfirmation } from "./confirm-data-table";
import { readDataGrids } from "./data-grids";
import { canLookUpDataTable, listDataTableLookups, toDataTableKey } from "./data-table-request";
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
    expect(prepared?.facts[0]?.passage).toContain("Norte = 91.84 (parsed: 91.84)");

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
  it.each(["1.234", "1,234"])("abstains on the ambiguous printed amount %s", async (printed) => {
    const grids = await readDataGrids(
      document(
        JSON.stringify([
          ["Region", "Rate"],
          ["West", printed],
          ["North", 1.234],
          ["East", "85.79"],
        ]),
        "application/json",
      ),
    );

    const { table } = replayDataTable({ grids, language: "de", selection: reading });

    expect(table?.observations.map(({ status, value }) => [status, value])).toStrictEqual([
      ["missing", null],
      ["value", 1.234],
      ["value", 85.79],
    ]);
  });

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

  it.each([
    [
      ["A", "C", "F"],
      ["value", "value", "value"],
    ],
    [
      ["High", "Low", "X"],
      ["value", "value", "suppressed"],
    ],
  ])("reads the categories %j", async (labels, statuses) => {
    const csv = ["Town,Class", ...labels.map((label, index) => `Town ${index},${label}`)];
    const grids = await readDataGrids(document(csv.join("\n"), "text/csv"));
    const selection = { ...reading, categorical: true };
    const { table } = replayDataTable({ grids, language: "en", selection });

    expect(table?.observations.map(({ status }) => status)).toStrictEqual(statuses);
  });

  it("reads a decimal with three digits that can't be thousands", async () => {
    const csv = "State,Index\nA,0.760\nB,.234\nC,1234.567";
    const grids = await readDataGrids(document(csv, "text/csv"));
    const { table } = replayDataTable({ grids, language: "en", selection: reading });

    expect(table?.observations.map(({ value }) => value)).toStrictEqual([0.76, 0.234, 1234.567]);
  });

  it("refuses a small spreadsheet that unpacks past the parse limit", async () => {
    const row = '<row><c t="inlineStr"><is><t>Norte</t></is></c><c><v>91.84</v></c></row>';
    const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${row.repeat(1_200_000)}</sheetData></worksheet>`;
    const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const rels = "http://schemas.openxmlformats.org/package/2006/relationships";
    const docRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const sheetType = "application/vnd.openxmlformats-officedocument.spreadsheetml";

    const parts = {
      "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${sheetType}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${sheetType}.worksheet+xml"/></Types>`,
      "_rels/.rels": `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${docRel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${docRel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${docRel}"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/worksheets/sheet1.xml": sheet,
    };

    const bytes = zipSync(
      Object.fromEntries(Object.entries(parts).map(([name, xml]) => [name, strToU8(xml)])),
      { level: 1 },
    );

    expect(bytes.length).toBeLessThan(sheet.length / 50);

    await expect(
      readDataGrids({
        bytes,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    ).rejects.toThrow(/uncompressed size limit/u);
  });

  it("abstains when the publisher supplies only prose", async () => {
    await expect(
      readDataGrids(document("North 12\nSouth 14", "text/plain")),
    ).resolves.toStrictEqual([]);
  });
});

describe(canLookUpDataTable, () => {
  it.each([
    ["<", ">"],
    ["≤", "<"],
    ["≥", ">"],
    ["+", "−"],
    ["-", ""],
    ["%", ""],
  ])("keeps %s distinct from %s in a population key", (first, second) => {
    expect(toDataTableKey({ ...request, population: `Age ${first}65` })).not.toBe(
      toDataTableKey({ ...request, population: `Age ${second}65` }),
    );
  });

  it("shares casing and accent variants, while keeping population and period in the key", () => {
    expect(canLookUpDataTable(request)).toBe(true);

    expect(toDataTableKey({ ...request, publication: " CENSO DEMOGRAFICO, 2022 " })).toBe(
      toDataTableKey(request),
    );

    expect(toDataTableKey({ ...request, population: null })).not.toBe(toDataTableKey(request));
    expect(toDataTableKey({ ...request, period: "2023" })).not.toBe(toDataTableKey(request));
  });

  it("keeps a request trusting other sites out of the publisher's row", () => {
    expect(toDataTableKey({ ...request, officialDomains: ["dados-ibge.example"] })).not.toBe(
      toDataTableKey(request),
    );
  });

  it("trusts no bare suffix or shared platform as a publisher's site", () => {
    const [trusted] = listDataTableLookups([
      {
        ...request,
        officialDomains: ["com", "gov.br", "attacker.github.io", "github.io", "ibge.gov.br"],
      },
    ]);

    const unowned = { ...request, officialDomains: ["gov.br", "github.io"] };

    expect(trusted?.request.officialDomains).toStrictEqual(["attacker.github.io", "ibge.gov.br"]);
    expect(canLookUpDataTable(unowned)).toBe(false);
    expect(listDataTableLookups([unowned])).toStrictEqual([]);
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
