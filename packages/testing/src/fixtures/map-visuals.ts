/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */

type Region = [id: string, name: string, value: number | null];

function regions(list: readonly Region[]) {
  return list.map(([id, name, value]) => ({ id, name, value }));
}

/** Ranges with values on every state: four classes, the lowest first. */
export const LITERACY_MAP = {
  baseMapId: "brazil-states" as const,
  classes: [
    {
      label: "Até 5%",
      regions: regions([
        ["BR-DF", "Distrito Federal", 2.8],
        ["BR-MS", "Mato Grosso do Sul", 4.8],
        ["BR-PR", "Paraná", 3.9],
        ["BR-RJ", "Rio de Janeiro", 2.9],
        ["BR-RS", "Rio Grande do Sul", 3],
        ["BR-SC", "Santa Catarina", 2.7],
        ["BR-SP", "São Paulo", 2.9],
      ]),
      upTo: 5,
    },
    {
      label: "Mais de 5% a 10%",
      regions: regions([
        ["BR-AC", "Acre", 9.9],
        ["BR-AP", "Amapá", 5.8],
        ["BR-AM", "Amazonas", 6.4],
        ["BR-ES", "Espírito Santo", 5.2],
        ["BR-GO", "Goiás", 5.3],
        ["BR-MT", "Mato Grosso", 5.8],
        ["BR-MG", "Minas Gerais", 5.4],
        ["BR-PA", "Pará", 8],
        ["BR-RO", "Rondônia", 5.9],
        ["BR-RR", "Roraima", 6.9],
        ["BR-TO", "Tocantins", 9],
      ]),
      upTo: 10,
    },
    {
      label: "Mais de 10% a 15%",
      regions: regions([
        ["BR-BA", "Bahia", 12.6],
        ["BR-CE", "Ceará", 14.1],
        ["BR-PE", "Pernambuco", 13.4],
        ["BR-RN", "Rio Grande do Norte", 14.5],
        ["BR-SE", "Sergipe", 13.6],
      ]),
      upTo: 15,
    },
    {
      label: "Mais de 15%",
      regions: regions([
        ["BR-AL", "Alagoas", 17.7],
        ["BR-MA", "Maranhão", 15.3],
        ["BR-PB", "Paraíba", 16],
        ["BR-PI", "Piauí", 17.2],
      ]),
      upTo: null,
    },
  ],
  kind: "map" as const,
  scale: "ranges" as const,
  source: "IBGE, Censo 2022",
  title: "Taxa de analfabetismo por estado, 2022 (15 anos ou mais)",
  unit: "%",
};

/** Ordered ranges a source publishes without numbers. */
export const HUMAN_DEVELOPMENT_MAP = {
  baseMapId: "brazil-states" as const,
  classes: [
    {
      label: "Médio",
      regions: regions([
        ["BR-AC", "Acre", null],
        ["BR-AL", "Alagoas", null],
        ["BR-BA", "Bahia", null],
        ["BR-MA", "Maranhão", null],
        ["BR-PA", "Pará", null],
        ["BR-PB", "Paraíba", null],
        ["BR-PI", "Piauí", null],
        ["BR-SE", "Sergipe", null],
      ]),
      upTo: null,
    },
    {
      label: "Alto",
      regions: regions([
        ["BR-AP", "Amapá", null],
        ["BR-AM", "Amazonas", null],
        ["BR-CE", "Ceará", null],
        ["BR-ES", "Espírito Santo", null],
        ["BR-GO", "Goiás", null],
        ["BR-MT", "Mato Grosso", null],
        ["BR-MS", "Mato Grosso do Sul", null],
        ["BR-MG", "Minas Gerais", null],
        ["BR-PR", "Paraná", null],
        ["BR-PE", "Pernambuco", null],
        ["BR-RJ", "Rio de Janeiro", null],
        ["BR-RN", "Rio Grande do Norte", null],
        ["BR-RS", "Rio Grande do Sul", null],
        ["BR-RO", "Rondônia", null],
        ["BR-RR", "Roraima", null],
        ["BR-SC", "Santa Catarina", null],
        ["BR-TO", "Tocantins", null],
      ]),
      upTo: null,
    },
    {
      label: "Muito alto",
      regions: regions([
        ["BR-DF", "Distrito Federal", null],
        ["BR-SP", "São Paulo", null],
      ]),
      upTo: null,
    },
  ],
  kind: "map" as const,
  scale: "ranges" as const,
  source: "PNUD, Atlas do Desenvolvimento Humano",
  title: "Faixa de IDH por estado, 2021",
  unit: null,
};

const PACIFIC = ["US-CA", "US-NV", "US-OR", "US-WA"];
const MOUNTAIN = ["US-AZ", "US-CO", "US-ID", "US-MT", "US-NM", "US-UT", "US-WY"];

const CENTRAL = [
  "US-AL",
  "US-AR",
  "US-IA",
  "US-IL",
  "US-KS",
  "US-LA",
  "US-MN",
  "US-MO",
  "US-MS",
  "US-ND",
  "US-NE",
  "US-OK",
  "US-SD",
  "US-TN",
  "US-TX",
  "US-WI",
];

const US_STATE_NAMES: Readonly<Record<string, string>> = {
  "US-AK": "Alasca",
  "US-AL": "Alabama",
  "US-AR": "Arkansas",
  "US-AZ": "Arizona",
  "US-CA": "Califórnia",
  "US-CO": "Colorado",
  "US-CT": "Connecticut",
  "US-DC": "Distrito de Colúmbia",
  "US-DE": "Delaware",
  "US-FL": "Flórida",
  "US-GA": "Geórgia",
  "US-HI": "Havaí",
  "US-IA": "Iowa",
  "US-ID": "Idaho",
  "US-IL": "Illinois",
  "US-IN": "Indiana",
  "US-KS": "Kansas",
  "US-KY": "Kentucky",
  "US-LA": "Luisiana",
  "US-MA": "Massachusetts",
  "US-MD": "Maryland",
  "US-ME": "Maine",
  "US-MI": "Michigan",
  "US-MN": "Minnesota",
  "US-MO": "Missouri",
  "US-MS": "Mississippi",
  "US-MT": "Montana",
  "US-NC": "Carolina do Norte",
  "US-ND": "Dakota do Norte",
  "US-NE": "Nebraska",
  "US-NH": "Nova Hampshire",
  "US-NJ": "Nova Jersey",
  "US-NM": "Novo México",
  "US-NV": "Nevada",
  "US-NY": "Nova York",
  "US-OH": "Ohio",
  "US-OK": "Oklahoma",
  "US-OR": "Oregon",
  "US-PA": "Pensilvânia",
  "US-RI": "Rhode Island",
  "US-SC": "Carolina do Sul",
  "US-SD": "Dakota do Sul",
  "US-TN": "Tennessee",
  "US-TX": "Texas",
  "US-UT": "Utah",
  "US-VA": "Virgínia",
  "US-VT": "Vermont",
  "US-WA": "Washington",
  "US-WI": "Wisconsin",
  "US-WV": "Virgínia Ocidental",
  "US-WY": "Wyoming",
};

function usStates(ids: readonly string[]) {
  return ids.map((id) => ({ id, name: US_STATE_NAMES[id] ?? id, value: null }));
}

const EASTERN = Object.keys(US_STATE_NAMES).filter(
  (id) => ![...PACIFIC, ...MOUNTAIN, ...CENTRAL, "US-AK", "US-HI"].includes(id),
);

/** Six categories, one per series color, on a map with insets. */
export const TIME_ZONES_MAP = {
  baseMapId: "usa-states" as const,
  classes: [
    { label: "Leste", regions: usStates(EASTERN), upTo: null },
    { label: "Central", regions: usStates(CENTRAL), upTo: null },
    { label: "Montanha", regions: usStates(MOUNTAIN), upTo: null },
    { label: "Pacífico", regions: usStates(PACIFIC), upTo: null },
    { label: "Alasca", regions: usStates(["US-AK"]), upTo: null },
    { label: "Havaí-Aleutas", regions: usStates(["US-HI"]), upTo: null },
  ],
  kind: "map" as const,
  scale: "categories" as const,
  source: "NIST",
  title: "Fuso horário predominante por estado, EUA",
  unit: null,
};

/** Brazil's five macro-regions, a wide crop that keeps its legend under the map. */
export const REGIONS_POPULATION_MAP = {
  baseMapId: "brazil-regions" as const,
  classes: [
    {
      label: "Até 20 milhões",
      regions: regions([
        ["BR-CO", "Centro-Oeste", 16.3],
        ["BR-N", "Norte", 17.3],
      ]),
      upTo: 20,
    },
    {
      label: "Mais de 20 a 60 milhões",
      regions: regions([
        ["BR-NE", "Nordeste", 54.6],
        ["BR-S", "Sul", 29.9],
      ]),
      upTo: 60,
    },
    { label: "Mais de 60 milhões", regions: regions([["BR-SE", "Sudeste", 84.8]]), upTo: null },
  ],
  kind: "map" as const,
  scale: "ranges" as const,
  source: "IBGE, Censo 2022",
  title: "População por região, 2022 (milhões de pessoas)",
  unit: null,
};
