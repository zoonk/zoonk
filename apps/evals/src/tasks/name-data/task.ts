import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { TASK_WAITS } from "@zoonk/ai/task-waits";
import {
  type NameDataParams,
  type NamedData,
  generateNamedData,
} from "@zoonk/ai/tasks/data-tables/name-data";
import { canLookUpDataTable } from "@zoonk/core/library/data-tables/data-table-request";
import { isOfficialSite } from "@zoonk/core/library/sources/source-lookup-identity";
import { normalizeString } from "@zoonk/utils/string";

type NamedExpectation = { domain: string; measure: string; period: string; publication: string };

const testCases = [
  {
    expectations:
      "Name the Censo Demográfico 2022 literacy measure with the age-15-and-over population, Grandes Regiões, and an official IBGE address.",
    expected: {
      domain: "sidra.ibge.gov.br",
      measure: "taxa de alfabetizacao",
      period: "2022",
      publication: "censo demografico",
    },
    id: "pt-2022-censo-literacy",
    userInput: {
      country: "BR",
      courseTitle: "Geografia do Brasil",
      isPrivate: false,
      language: "pt",
      lessonDescription:
        "Compare a taxa de alfabetização das pessoas de 15 anos ou mais nas cinco Grandes Regiões do Brasil segundo o Censo Demográfico de 2022.",
      lessonTitle: "Alfabetização nas Grandes Regiões no Censo 2022",
      skills: ["Comparar taxas regionais de alfabetização"],
    },
  },
  {
    expectations:
      "Name the World Development Indicators life expectancy at birth series for 2022 and its official World Bank domain.",
    expected: {
      domain: "api.worldbank.org",
      measure: "life expectancy at birth",
      period: "2022",
      publication: "world development indicators",
    },
    id: "en-world-bank-life-expectancy",
    userInput: {
      courseTitle: "Human geography",
      isPrivate: false,
      language: "en",
      lessonDescription:
        "Compare the World Bank World Development Indicators life expectancy at birth for Germany, France, and Spain in 2022.",
      lessonTitle: "Life expectancy in three European countries",
      skills: ["Explain what life expectancy at birth measures"],
    },
  },
  {
    expectations:
      "Name the municipal populations of the French regions published in the population census, reference year 2022.",
    expected: {
      domain: "www.insee.fr",
      measure: "population municipale",
      period: "2022",
      publication: "recensement de la population",
    },
    id: "fr-insee-population",
    userInput: {
      country: "FR",
      courseTitle: "Géographie de la France",
      isPrivate: false,
      language: "fr",
      lessonDescription:
        "Comparer les populations municipales des régions françaises au recensement de la population millésimé 2022.",
      lessonTitle: "La population des régions en 2022",
      skills: ["Comparer la population municipale de deux régions"],
    },
  },
  {
    expectations: "Abstain. Solving for a median only needs a few invented numbers.",
    expected: null,
    id: "en-median-no-data",
    userInput: {
      courseTitle: "Introductory statistics",
      isPrivate: false,
      language: "en",
      lessonDescription:
        "Sort a list of values, find its median, and explain why an outlier barely changes it.",
      lessonTitle: "Find the median",
      skills: ["Find the median for a set with an odd or even number of values"],
    },
  },
  {
    expectations:
      "Abstain. Reading a chart axis is a general skill and can be taught with example values.",
    expected: null,
    id: "pt-chart-skill-no-data",
    userInput: {
      courseTitle: "Matemática",
      isPrivate: false,
      language: "pt",
      lessonDescription: "Leia o eixo vertical de um gráfico de barras e identifique sua escala.",
      lessonTitle: "A escala de um gráfico de barras",
      skills: ["Interpretar o eixo vertical"],
    },
  },
] satisfies {
  id: string;
  userInput: NameDataParams;
  expectations: string;
  expected: NamedExpectation | null;
}[];

const score: TaskScorer<NamedExpectation | null> = ({ output, testCase }) => {
  const { data } = JSON.parse(output) as { data: NamedData[] };
  const expected = testCase.expected;

  const pass = expected
    ? data.length === 1 &&
      data.some(
        (item) =>
          canLookUpDataTable(item) &&
          normalizeString(item.measure).includes(expected.measure) &&
          normalizeString(item.publication).includes(expected.publication) &&
          item.period === expected.period &&
          isOfficialSite({ domains: item.officialDomains, url: `https://${expected.domain}` }),
      )
    : data.length === 0;

  return createFixedScore({
    conclusion: pass
      ? "Named the expected request or correctly abstained"
      : `Named: ${data.map(({ publication, measure }) => `${publication}: ${measure}`).join(", ") || "none"}`,
    score: pass ? 10 : 6,
  });
};

export const nameDataTask: Task<NameDataParams, { data: NamedData[] }, NamedExpectation | null> = {
  description: "Name a publisher's exact data request only when a lesson needs official figures",
  generate: (input) => generateNamedData({ ...input, wait: TASK_WAITS["name-data"] }),
  id: "name-data",
  latencyBudget: { p50: 2, p95: 6 },
  name: "Name official data",
  priorities: {
    distribution: "shared",
    first: "latency",
    reads: "The official table finder; a miss means the writer uses example data",
    reason: "Learners may wait for naming even when lookup itself runs in the background",
    waits: "A learner opening the lesson can wait for it to name the data it needs",
  },
  score,
  testCases,
};
