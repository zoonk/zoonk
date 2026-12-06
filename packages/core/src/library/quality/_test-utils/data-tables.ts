import {
  type ConfirmedDataTable,
  type DataObservation,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type TableChart } from "@zoonk/ai/tasks/visuals/visual-schema";

const REGIONS: DataObservation[] = [
  { column: null, id: "o1", printed: "91.84", row: "Norte", status: "value", value: 91.84 },
  { column: null, id: "o2", printed: "85.79", row: "Nordeste", status: "value", value: 85.79 },
  { column: null, id: "o3", printed: "96.08", row: "Sudeste", status: "value", value: 96.08 },
  { column: null, id: "o4", printed: "96.55", row: "Sul", status: "value", value: 96.55 },
  { column: null, id: "o5", printed: "94.94", row: "Centro-Oeste", status: "value", value: 94.94 },
  { column: null, id: "o6", printed: "X", row: "Exterior", status: "suppressed", value: null },
  { column: null, id: "o7", printed: "Alta", row: "Faixa", status: "value", value: null },
];

/** The 2022 Census literacy rates by region, as the lookup confirms them from IBGE's table. */
export function censoLiteracyTable(attrs?: Partial<ConfirmedDataTable>): ConfirmedDataTable {
  return {
    geography: "Brasil e Grandes Regiões",
    id: "censo-2022-literacy",
    language: "pt",
    measure: "Taxa de alfabetização",
    observations: REGIONS,
    period: "2022",
    population: "Pessoas de 15 anos ou mais de idade",
    publication: "Censo Demográfico 2022",
    publisher: "IBGE",
    sourceHash: "hash-10091",
    sourceId: "11111111-1111-4111-8111-111111111111",
    title: "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
    unit: "%",
    url: "https://sidra.ibge.gov.br/tabela/10091",
    ...attrs,
  };
}

/** Literacy in three regions, as a writer picks the cells from `DATA`. */
export function regionLiteracyChart(attrs?: Partial<TableChart>): TableChart {
  return {
    axisStart: null,
    categories: ["North", "Northeast", "South"],
    categoryLabel: "Region",
    chart: "bar",
    kind: "chart",
    series: [{ name: "Literacy", observations: ["o1", "o2", "o4"] }],
    table: "censo-2022-literacy",
    title: "Literacy rate by region, 2022",
    valueLabel: "Literacy rate",
    ...attrs,
  };
}
