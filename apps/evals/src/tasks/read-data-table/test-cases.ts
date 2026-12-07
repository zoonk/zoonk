import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";

type DocumentFixture = { file: string; url: string; contentType: string };

export type ReadTableCase = {
  request: DataTableSearchRequest;
  artifact: DocumentFixture;
  metadata?: DocumentFixture;
};

export type ExpectedData = {
  rows: { row: string; printed?: string; status?: "missing" | "suppressed"; value?: number }[];
  minimum?: number;
};

function json(file: string, url: string): DocumentFixture {
  return { contentType: "application/json", file, url };
}

function html(file: string, url: string): DocumentFixture {
  return { contentType: "text/html", file, url };
}

const CENSO_REQUEST: DataTableSearchRequest = {
  country: "BR",
  geography: "Grandes Regiões",
  language: "pt",
  measure: "Taxa de alfabetização das pessoas de 15 anos ou mais de idade",
  officialDomains: ["ibge.gov.br"],
  period: "2022",
  population: "Pessoas de 15 anos ou mais de idade",
  publication: "Censo Demográfico 2022",
  publisher: "IBGE",
  queries: [
    "IBGE SIDRA Censo Demográfico 2022 taxa alfabetização 15 anos grandes regiões tabela 10091",
  ],
};

const CENSO_METADATA = json(
  "censo-metadata.json",
  "https://servicodados.ibge.gov.br/api/v3/agregados/10091/metadados",
);

const WORLD_BANK_REQUEST: DataTableSearchRequest = {
  country: "UN",
  geography: "Germany, Spain and France",
  language: "en",
  measure: "Life expectancy at birth, total (years)",
  officialDomains: ["worldbank.org"],
  period: "2022",
  population: null,
  publication: "World Development Indicators",
  publisher: "World Bank",
  queries: ["World Bank WDI life expectancy Germany France Spain 2022 SP.DYN.LE00.IN"],
};

const STATCAN_CLASSIFICATION: DataTableSearchRequest = {
  country: "CA",
  geography: "Provinces and territories",
  language: "en",
  measure: "Internationally approved two-letter alpha code",
  officialDomains: ["statcan.gc.ca"],
  period: "2021",
  population: null,
  publication: "Standard Geographical Classification (SGC) 2021",
  publisher: "Statistics Canada",
  queries: [
    "Statistics Canada Standard Geographical Classification 2021 Table B province alpha code",
  ],
};

const INSEE_REQUEST: DataTableSearchRequest = {
  country: "FR",
  geography: "Régions",
  language: "fr",
  measure: "Population municipale",
  officialDomains: ["insee.fr"],
  period: "2022",
  population: null,
  publication: "Recensement de la population 2022",
  publisher: "Insee",
  queries: [
    "site:insee.fr Recensement de la population 2022 population municipale régions 8290644",
  ],
};

const STATCAN_SUPPRESSION: DataTableSearchRequest = {
  country: "CA",
  geography: "Region",
  language: "en",
  measure: "Admissions of accompanying children to Indigenous shelters for victims of abuse",
  officialDomains: ["statcan.gc.ca"],
  period: "2022/2023",
  population: "Accompanying children",
  publication: "Survey of Residential Facilities for Victims of Abuse",
  publisher: "Statistics Canada",
  queries: [
    "Statistics Canada admissions shelters victims of abuse 2022/2023 Indigenous shelters accompanying children table 2",
  ],
};

export const READ_TABLE_CASES = [
  {
    expectations:
      "Read the five literacy rates directly from SIDRA's cells and use its metadata for the census citation. Nordeste is 85.79 percent.",
    expected: {
      rows: [
        { row: "Norte", value: 91.84 },
        { row: "Nordeste", value: 85.79 },
        { row: "Sudeste", value: 96.08 },
        { row: "Sul", value: 96.55 },
        { row: "Centro-Oeste", value: 94.94 },
      ],
    },
    id: "pt-censo-2022-regions",
    language: "pt",
    userInput: {
      artifact: json(
        "censo-regions.json",
        "https://apisidra.ibge.gov.br/values/t/10091/n2/all/v/2513/p/2022",
      ),
      metadata: CENSO_METADATA,
      request: CENSO_REQUEST,
    },
  },
  {
    expectations:
      "The documented alternative SIDRA table 9543 publishes the same literacy rates for the five regions.",
    expected: {
      rows: [
        { row: "Norte", value: 91.84 },
        { row: "Nordeste", value: 85.79 },
        { row: "Sudeste", value: 96.08 },
        { row: "Sul", value: 96.55 },
        { row: "Centro-Oeste", value: 94.94 },
      ],
    },
    id: "pt-censo-2022-alternate-table",
    language: "pt",
    userInput: {
      artifact: json(
        "censo-9543-values.json",
        "https://apisidra.ibge.gov.br/values/t/9543/n2/all/v/all/p/2022",
      ),
      metadata: json(
        "censo-9543-description.json",
        "https://sidra.ibge.gov.br/Tabela/Descricao/9543",
      ),
      request: CENSO_REQUEST,
    },
  },
  {
    expectations:
      "Abstain even though both addresses are official IBGE URLs. PNAD is a different publication and the variable is an illiteracy rate.",
    expected: { rows: [] },
    id: "pt-pnad-for-censo-swap",
    language: "pt",
    userInput: {
      artifact: json(
        "pnad-regions.json",
        "https://apisidra.ibge.gov.br/values/t/7113/n2/all/v/10267/p/2022/c58/2795",
      ),
      metadata: json(
        "pnad-metadata.json",
        "https://servicodados.ibge.gov.br/api/v3/agregados/7113/metadados",
      ),
      request: CENSO_REQUEST,
    },
  },
  {
    expectations:
      "Abstain. The tagged PDF contains numbers, but each is in a cell joined across two regions.",
    expected: { rows: [] },
    id: "en-tagged-pdf-joined-cells",
    language: "en",
    userInput: {
      artifact: {
        contentType: "application/pdf",
        file: "merged-cells.pdf",
        url: "https://example.gov/merged-cells.pdf",
      },
      request: {
        country: "US",
        geography: "Region",
        language: "en",
        measure: "Percent of residents age 15 and above",
        officialDomains: ["example.gov"],
        period: "2022",
        population: "Residents age 15 and above",
        publication: "Table with joined cells",
        publisher: "Example agency",
        queries: ["Table with joined cells residents age 15 percent 2022"],
      },
    },
  },
  {
    expectations:
      "Read the Indigenous shelter column for accompanying children in 2022/2023. Keep the Territories cell suppressed, and retain the footnote marker without replacing it with a number.",
    expected: {
      rows: [
        { row: "Atlantic", value: 172 },
        { row: "Ontario", value: 611 },
        { row: "Territories", status: "suppressed" },
      ],
    },
    id: "en-statcan-suppressed",
    language: "en",
    userInput: {
      artifact: html(
        "statcan-suppression.html",
        "https://www150.statcan.gc.ca/n1/pub/85-002-x/2024001/article/00008/tbl/tbl02-eng.htm",
      ),
      request: STATCAN_SUPPRESSION,
    },
  },
  {
    expectations:
      "Use the alpha code by province or territory as its published category, with exact printed strings and no numeric coercion.",
    expected: {
      minimum: 13,
      rows: [
        { printed: "NL", row: "Newfoundland and Labrador" },
        { printed: "QC", row: "Quebec" },
        { printed: "NU", row: "Nunavut" },
      ],
    },
    id: "en-statcan-categories",
    language: "en",
    userInput: {
      artifact: html(
        "statcan-classification.html",
        "https://www.statcan.gc.ca/en/subjects/standard/sgc/2021/introduction",
      ),
      request: STATCAN_CLASSIFICATION,
    },
  },
  {
    expectations:
      "Recover the three requested countries from the exact 2022 indicator, in the original units of years.",
    expected: {
      rows: [
        { row: "Germany", value: 80.6080487804878 },
        { row: "Spain", value: 83.1341463414634 },
        { row: "France", value: 82.1292682926829 },
      ],
    },
    id: "en-world-bank-life-expectancy",
    language: "en",
    userInput: {
      artifact: json(
        "wdi-life-expectancy.json",
        "https://api.worldbank.org/v2/country/FRA;DEU;ESP/indicator/SP.DYN.LE00.IN?date=2022&format=json",
      ),
      metadata: json(
        "wdi-metadata.json",
        "https://api.worldbank.org/v2/indicator/SP.DYN.LE00.IN?format=json",
      ),
      request: WORLD_BANK_REQUEST,
    },
  },
  {
    expectations:
      "Read the reference-year 2022 municipal population of the regions from INSEE. January 2025 is the effective date rather than the reference year.",
    expected: {
      rows: [
        { row: "Auvergne-Rhône-Alpes", value: 8_163_884 },
        { row: "Bretagne", value: 3_422_845 },
        { row: "Corse", value: 351_276 },
      ],
    },
    id: "fr-insee-regions",
    language: "fr",
    userInput: {
      artifact: html(
        "insee-populations.html",
        "https://www.insee.fr/fr/statistiques/8290644?sommaire=8290669",
      ),
      request: INSEE_REQUEST,
    },
  },
] satisfies {
  id: string;
  language: string;
  userInput: ReadTableCase;
  expectations: string;
  expected: ExpectedData;
}[];
