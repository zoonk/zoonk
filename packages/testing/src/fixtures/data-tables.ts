import { randomUUID } from "node:crypto";
import { type DataTable, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { sourceFixture } from "./sources";

const CENSO_REGION_OBSERVATIONS = [
  { column: null, id: "o1", printed: "91.84", row: "Norte", status: "value", value: 91.84 },
  { column: null, id: "o2", printed: "85.79", row: "Nordeste", status: "value", value: 85.79 },
  { column: null, id: "o3", printed: "96.08", row: "Sudeste", status: "value", value: 96.08 },
  { column: null, id: "o4", printed: "96.55", row: "Sul", status: "value", value: 96.55 },
  { column: null, id: "o5", printed: "94.94", row: "Centro-Oeste", status: "value", value: 94.94 },
] as const;

/** A confirmed table drawn from a stored artifact, unless `sourceId: null` makes it a miss. */
export async function dataTableFixture(attrs?: FixtureAttrs<DataTable, "cells" | "observations">) {
  const source =
    attrs?.sourceId === undefined
      ? await sourceFixture({
          mimeType: "application/json",
          url: `https://apisidra.ibge.gov.br/values/t/10091/${randomUUID()}`,
        })
      : null;

  return db
    .insert(tables.dataTables)
    .values({
      checkedAt: new Date(),
      geography: "Brasil e Grandes Regiões",
      language: "pt",
      measure: "Taxa de alfabetização",
      observations: CENSO_REGION_OBSERVATIONS,
      period: "2022",
      population: "Pessoas de 15 anos ou mais de idade",
      publication: "Censo Demográfico 2022",
      publisher: "IBGE",
      requestKey: `test-data-${randomUUID()}`,
      sourceHash: source?.contentHash ?? null,
      sourceId: source?.id ?? null,
      title: "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
      unit: "%",
      url: "https://sidra.ibge.gov.br/tabela/10091",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export async function lessonDataTableFixture(attrs: { dataTableId: string; lessonId: string }) {
  return db.insert(tables.lessonDataTables).values(attrs).returning().then(foundRow);
}
