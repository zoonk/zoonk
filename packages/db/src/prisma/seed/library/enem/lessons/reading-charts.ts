import { t } from "../../../_utils/localize";
import { option } from "../../content";
import { type SeedLesson } from "../../types";
import { censoLiteracyTable } from "../enem-data-tables";
import { literacyMap } from "./region-practices";

/** IBGE's table 10091 as published, for the five regions. */
const literacyChart = {
  axisStart: null,
  categories: censoLiteracyTable.observations.map(({ row }) => row),
  categoryLabel: t("Region", "Região"),
  chart: "bar",
  drawnFrom: {
    observations: [censoLiteracyTable.observations.map(({ id }) => id)],
    sourceHash: censoLiteracyTable.sourceHash,
    table: censoLiteracyTable.id,
  },
  kind: "chart",
  series: [
    {
      name: censoLiteracyTable.measure,
      values: censoLiteracyTable.observations.map(({ value }) => value),
    },
  ],
  source: "IBGE, Censo Demográfico 2022",
  sourceUrl: "https://sidra.ibge.gov.br/tabela/10091",
  title: t(
    "Literacy rate of people aged 15 or older, by region, 2022",
    "Taxa de alfabetização das pessoas de 15 anos ou mais, por região, 2022",
  ),
  unit: "%",
  valueLabel: t("Literacy rate", "Taxa de alfabetização"),
};

export const readingChartsLesson: SeedLesson = {
  canDo: t(
    "You'll read a chart's title, unit, axis and source before comparing its numbers.",
    "Você vai ler o título, a unidade, o eixo e a fonte de um gráfico antes de comparar os números.",
  ),
  description: t("Read the axes before the numbers.", "Leia os eixos antes dos números."),
  key: "reading-charts",
  minutes: 4,
  skills: ["read-charts"],
  steps: [
    {
      content: {
        text: t(
          "Lia meets an ENEM question with a bar chart of literacy in Brazil's regions. She jumps to the tallest bar and marks an answer. The question asked about something else. What did she skip?",
          "Lia encontra uma questão do ENEM com um gráfico de barras sobre alfabetização nas regiões do Brasil. Ela vai direto à barra mais alta e marca uma resposta. A questão pedia outra coisa. O que ela pulou?",
        ),
        variant: "text",
      },
      kind: "hook",
    },
    {
      content: {
        text: t(
          "The axis starts at 70. That makes Class C's bar look much taller than Class A's, even though the scores are only 5 points apart: 83 − 78 = 5.\n\nWhen the axis is cut, compare the numbers, not the bar heights.",
          "O eixo começa em 70. Isso faz a barra da turma C parecer bem mais alta que a da turma A, embora as notas tenham só 5 pontos de diferença: 83 − 78 = 5.\n\nQuando o eixo é cortado, compare os números, não a altura das barras.",
        ),
        title: t("Check where the axis starts", "Veja onde o eixo começa"),
        visual: {
          axisStart: 70,
          categories: ["A", "B", "C"],
          categoryLabel: t("Class", "Turma"),
          chart: "bar",
          kind: "chart",
          series: [{ name: t("Average score", "Nota média"), values: [78, 80, 83] }],
          source: null,
          title: t("Average score by class", "Nota média por turma"),
          unit: null,
          valueLabel: t("Average score", "Nota média"),
        },
      },
      kind: "explanation",
    },
    {
      content: {
        text: t(
          "Before comparing bars, read what frames them:\n\n- The **title** says what was measured: the share of people aged 15 or older who can read and write\n- The **unit** says how: a percentage of each region's people, not a count\n- The **source** says who measured it and when: IBGE's 2022 census\n\nOnly then compare: Nordeste (the Northeast) is lowest, at 85.79%.",
          "Antes de comparar as barras, leia o que está em volta delas:\n\n- O **título** diz o que foi medido: a parcela das pessoas de 15 anos ou mais que sabem ler e escrever\n- A **unidade** diz como: uma porcentagem das pessoas de cada região, não uma contagem\n- A **fonte** diz quem mediu e quando: o Censo 2022 do IBGE\n\nSó então compare: o Nordeste tem a menor taxa, 85,79%.",
        ),
        title: t("Read the frame before the bars", "Leia a moldura antes das barras"),
        visual: literacyChart,
      },
      kind: "explanation",
    },
    literacyMap,
    {
      content: {
        basis: null,
        options: [
          option(
            "northeast",
            t("Nordeste (Northeast)", "Nordeste"),
            t("Its bar is the shortest: 85.79%.", "A barra dele é a mais curta: 85,79%."),
            true,
          ),
          option(
            "north",
            t("Norte (North)", "Norte"),
            t(
              "The North comes second from the bottom, at 91.84%.",
              "O Norte vem em segundo de baixo para cima, com 91,84%.",
            ),
          ),
          option(
            "south",
            t("Sul (South)", "Sul"),
            t("Sul (the South) has the highest rate, 96.55%.", "O Sul tem a maior taxa, 96,55%."),
          ),
        ],
        question: t(
          "In 2022, which region had the lowest literacy rate among people aged 15 or older?",
          "Em 2022, qual região tinha a menor taxa de alfabetização entre as pessoas de 15 anos ou mais?",
        ),
        visual: literacyChart,
      },
      kind: "check",
    },
  ],
  title: t("Reading charts", "Leitura de gráficos"),
};
