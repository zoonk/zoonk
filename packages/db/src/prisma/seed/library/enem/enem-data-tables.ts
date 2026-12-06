import { createHash } from "node:crypto";
import { type PrismaClient } from "../../../../generated/prisma/client";
import { libraryIds } from "../library-ids";

const ARTIFACT_URL = "https://apisidra.ibge.gov.br/values/t/10091/n2/all/v/2513/p/2022";
const PAGE_URL = "https://sidra.ibge.gov.br/tabela/10091";

const TITLE =
  "Taxa de alfabetização da população, total e quilombola, de 15 anos ou mais de idade, por sexo, grupos de idade, localização e situação do domicílio";

/** SIDRA's answer for table 10091 by region, as fetched: one record naming its columns, then a record per region. */
const COLUMNS = [
  "NC",
  "NN",
  "MC",
  "MN",
  "V",
  "D1C",
  "D1N",
  "D2C",
  "D2N",
  "D3C",
  "D3N",
  "D4C",
  "D4N",
  "D5C",
  "D5N",
  "D6C",
  "D6N",
  "D7C",
  "D7N",
] as const;

const COLUMN_NAMES = [
  "Nível Territorial (Código)",
  "Nível Territorial",
  "Unidade de Medida (Código)",
  "Unidade de Medida",
  "Valor",
  "Grande Região (Código)",
  "Grande Região",
  "Variável (Código)",
  "Variável",
  "Ano (Código)",
  "Ano",
  "Situação do domicílio (Código)",
  "Situação do domicílio",
  "Sexo (Código)",
  "Sexo",
  "Grupo de idade (Código)",
  "Grupo de idade",
  "Localização do domicílio (Código)",
  "Localização do domicílio",
];

const REGION_ROWS = [
  [
    "2",
    "Grande Região",
    "2",
    "%",
    "91.84",
    "1",
    "Norte",
    "2513",
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    "2022",
    "2022",
    "6795",
    "Total",
    "6794",
    "Total",
    "95253",
    "Total",
    "32776",
    "Total",
  ],
  [
    "2",
    "Grande Região",
    "2",
    "%",
    "85.79",
    "2",
    "Nordeste",
    "2513",
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    "2022",
    "2022",
    "6795",
    "Total",
    "6794",
    "Total",
    "95253",
    "Total",
    "32776",
    "Total",
  ],
  [
    "2",
    "Grande Região",
    "2",
    "%",
    "96.08",
    "3",
    "Sudeste",
    "2513",
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    "2022",
    "2022",
    "6795",
    "Total",
    "6794",
    "Total",
    "95253",
    "Total",
    "32776",
    "Total",
  ],
  [
    "2",
    "Grande Região",
    "2",
    "%",
    "96.55",
    "4",
    "Sul",
    "2513",
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    "2022",
    "2022",
    "6795",
    "Total",
    "6794",
    "Total",
    "95253",
    "Total",
    "32776",
    "Total",
  ],
  [
    "2",
    "Grande Região",
    "2",
    "%",
    "94.94",
    "5",
    "Centro-Oeste",
    "2513",
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    "2022",
    "2022",
    "6795",
    "Total",
    "6794",
    "Total",
    "95253",
    "Total",
    "32776",
    "Total",
  ],
];

const toRecord = (row: readonly string[]) =>
  Object.fromEntries(COLUMNS.map((column, index) => [column, row[index]]));

const artifactText = JSON.stringify([COLUMN_NAMES, ...REGION_ROWS].map((row) => toRecord(row)));
const VALUE_COLUMN = COLUMNS.indexOf("V");
const REGION_COLUMN = COLUMNS.indexOf("D1N");

export const censoLiteracyTable = {
  id: libraryIds.dataTable("ibge-censo-2022-literacy-regions"),
  measure: "Taxa de alfabetização",
  observations: REGION_ROWS.map((row, index) => ({
    column: null,
    id: `o${String(index + 1)}`,
    printed: row[VALUE_COLUMN] ?? "",
    row: row[REGION_COLUMN] ?? "",
    status: "value" as const,
    value: Number(row[VALUE_COLUMN]),
  })),
  sourceHash: createHash("sha256").update(artifactText).digest("hex"),
};

const sourceId = libraryIds.source("ibge-sidra-10091-regions");

/** The table as a lookup confirms it: the artifact, the cells read from it and the lesson it drew. */
export async function writeEnemDataTables({ now, prisma }: { now: Date; prisma: PrismaClient }) {
  const source = {
    contentHash: censoLiteracyTable.sourceHash,
    extractedText: artifactText,
    fetchedAt: now,
    identityKey: ARTIFACT_URL.replace("https://", ""),
    kind: "official" as const,
    language: "pt",
    mimeType: "application/json",
    publisher: "IBGE",
    title: TITLE,
    url: ARTIFACT_URL,
  };

  const table = {
    cells: {
      artifactUrl: ARTIFACT_URL,
      categorical: false,
      columnHeaderRows: [1],
      observations: censoLiteracyTable.observations.map(({ id }, index) => ({
        column: VALUE_COLUMN,
        id,
        row: index + 2,
      })),
      pageUrl: PAGE_URL,
      rowHeaderColumns: [REGION_COLUMN],
      table: 0,
    },
    checkedAt: now,
    geography: "Grandes Regiões",
    language: "pt",
    measure: censoLiteracyTable.measure,
    observations: censoLiteracyTable.observations,
    period: "2022",
    population: "Pessoas de 15 anos ou mais de idade",
    publication: "Censo Demográfico 2022",
    publisher: "IBGE",
    requestKey: "seed:ibge-censo-2022-literacy-regions",
    sourceHash: censoLiteracyTable.sourceHash,
    sourceId,
    title: TITLE,
    unit: "%",
    url: PAGE_URL,
  };

  await prisma.source.upsert({
    create: { id: sourceId, ...source },
    update: source,
    where: { id: sourceId },
  });

  await prisma.dataTable.upsert({
    create: { id: censoLiteracyTable.id, ...table },
    update: table,
    where: { id: censoLiteracyTable.id },
  });

  await prisma.lessonDataTable.createMany({
    data: (["en", "pt"] as const).map((language) => ({
      dataTableId: censoLiteracyTable.id,
      lessonId: libraryIds.lesson("enem", "reading-charts", language),
    })),
    skipDuplicates: true,
  });
}
