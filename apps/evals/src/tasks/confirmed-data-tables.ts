import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";

/** IBGE's table 10091 as the lookup confirms it: literacy, not illiteracy, is what it publishes. */
export const CENSO_2022_LITERACY_BY_REGION: ConfirmedDataTable = {
  geography: "Grandes Regiões",
  id: "censo-2022-alfabetizacao-regioes",
  language: "pt",
  measure: "Taxa de alfabetização",
  observations: [
    { column: null, id: "o1", printed: "91,84", row: "Norte", status: "value", value: 91.84 },
    { column: null, id: "o2", printed: "85,79", row: "Nordeste", status: "value", value: 85.79 },
    { column: null, id: "o3", printed: "96,08", row: "Sudeste", status: "value", value: 96.08 },
    { column: null, id: "o4", printed: "96,55", row: "Sul", status: "value", value: 96.55 },
    {
      column: null,
      id: "o5",
      printed: "94,94",
      row: "Centro-Oeste",
      status: "value",
      value: 94.94,
    },
  ],
  period: "2022",
  population: "Pessoas de 15 anos ou mais de idade",
  publication: "Censo Demográfico 2022",
  publisher: "IBGE",
  sourceHash: "eval-sidra-10091",
  sourceId: "00000000-0000-4000-8000-000000010091",
  title:
    "Taxa de alfabetização das pessoas de 15 anos ou mais de idade, por Grandes Regiões (Censo Demográfico 2022)",
  unit: "%",
  url: "https://sidra.ibge.gov.br/tabela/10091",
};
