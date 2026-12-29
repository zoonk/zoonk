import { type TestCase } from "@/lib/types";
import { type JudgeTaughtPartsParams } from "@zoonk/ai/tasks/schools/judge-taught-parts";
import lessons from "../_fixtures/drawn-school-lessons.json";
import { SCHOOL_ITEMS } from "../_fixtures/school-items";

/** Whether the lesson teaches each part, in order. */
export type TaughtPartsExpected = { taught: readonly boolean[] };

const {
  "equal-fractions": fractions,
  "repeat-while-free": repeating,
  "paint-that-matches": paint,
  "seat-belt": belt,
  "votes-in-a-spreadsheet": votes,
} = lessons;

const FRACTIONS = SCHOOL_ITEMS.fractions;

const ALGORITHMS = {
  code: "EF03CO02",
  examples: null,
  explanation:
    "Os algoritmos aqui devem ser descritos através de sequências de instruções que podem ser repetidas um número de vezes que não é conhecido de antemão. Nestes casos, esta repetição é controlada por alguma condição (sentença lógica). Os ciclos de repetição devem ser simples, isto é, não devem conter outros ciclos.",
  text: "Criar e simular algoritmos representados em linguagem oral, escrita ou pictográfica, que incluam sequências e repetições simples com condição (iterações indefinidas), para resolver problemas de forma independente e em colaboração.",
};

const SAFETY = {
  code: "EM13CNT306",
  examples: null,
  explanation: null,
  text: "Avaliar os riscos envolvidos em atividades cotidianas, aplicando conhecimentos das Ciências da Natureza, para justificar o uso de equipamentos e recursos, bem como comportamentos de segurança, visando à integridade física, individual e coletiva, e socioambiental, podendo fazer uso de dispositivos e aplicativos digitais que viabilizem a estruturação de simulações de tais riscos.",
};

const SURVEYS = {
  code: "EF06MA33",
  examples: null,
  explanation: null,
  text: "Planejar e coletar dados de pesquisa referente a práticas sociais escolhidas pelos alunos e fazer uso de planilhas eletrônicas para registro, representação e interpretação das informações, em tabelas, vários tipos de gráficos e texto.",
};

const RATIO_TABLES = {
  code: "6.RP.A.3.a",
  examples: null,
  explanation: null,
  text: "Make tables of equivalent ratios relating quantities with whole number measurements, find missing values in the tables, and plot the pairs of values on the coordinate plane. Use tables to compare ratios.",
};

const BASE = { language: "pt" } as const;

export const TEST_CASES: TestCase<TaughtPartsExpected, JudgeTaughtPartsParams>[] = [
  {
    expected: { taught: [true, true] },
    id: "together-is-for-the-class-pt",
    origin: "production",
    userInput: {
      ...BASE,
      curriculum: {
        items: [ALGORITHMS],
        parts: [
          { asks: "e repetições simples com condição (iterações indefinidas),", code: "EF03CO02" },
          {
            asks: "para resolver problemas de forma independente e em colaboração.",
            code: "EF03CO02",
          },
        ],
      },
      lesson: repeating,
      stage: "children",
    },
  },
  {
    expected: { taught: [true, true] },
    id: "compare-and-order-pt",
    userInput: {
      ...BASE,
      curriculum: {
        items: [FRACTIONS],
        parts: [
          { asks: "Compreender, comparar e ordenar frações", code: FRACTIONS.code },
          { asks: "identificando frações equivalentes", code: FRACTIONS.code },
        ],
      },
      lesson: fractions,
      stage: "youngTeens",
    },
  },
  {
    expected: { taught: [true, true] },
    id: "risk-and-equipment-pt",
    userInput: {
      ...BASE,
      curriculum: {
        items: [SAFETY],
        parts: [
          {
            asks: "Avaliar os riscos envolvidos em atividades cotidianas, aplicando conhecimentos das Ciências da Natureza",
            code: SAFETY.code,
          },
          { asks: "para justificar o uso de equipamentos e recursos", code: SAFETY.code },
        ],
      },
      lesson: belt,
      stage: null,
    },
  },
  {
    expected: { taught: [false, true] },
    id: "a-part-nobody-taught-pt",
    userInput: {
      ...BASE,
      curriculum: {
        items: [FRACTIONS],
        parts: [
          { asks: "resultado de divisão", code: FRACTIONS.code },
          { asks: "identificando frações equivalentes", code: FRACTIONS.code },
        ],
      },
      lesson: fractions,
      stage: "youngTeens",
    },
  },
  {
    expected: { taught: [false] },
    id: "shown-and-never-done-pt",
    userInput: {
      ...BASE,
      curriculum: {
        items: [FRACTIONS],
        parts: [{ asks: "Compreender, comparar e ordenar frações", code: FRACTIONS.code }],
      },
      lesson: { ...fractions, practice: [], question: undefined },
      stage: "youngTeens",
    },
  },
  {
    expected: { taught: [true] },
    id: "corrected-before-it-was-shown-pt",
    origin: "production",
    userInput: {
      ...BASE,
      curriculum: {
        items: [SURVEYS],
        parts: [
          {
            asks: "fazer uso de planilhas eletrônicas para registro, representação e interpretação das informações, em tabelas, vários tipos de gráficos e texto.",
            code: SURVEYS.code,
          },
        ],
      },
      lesson: votes,
      stage: "youngTeens",
    },
  },
  {
    expected: { taught: [true, false, true] },
    id: "tables-filled-in-and-nothing-plotted-en",
    origin: "production",
    userInput: {
      curriculum: {
        items: [RATIO_TABLES],
        parts: [
          {
            asks: "Make tables of equivalent ratios relating quantities with whole number measurements, find missing values in the tables",
            code: RATIO_TABLES.code,
          },
          { asks: "plot the pairs of values on the coordinate plane", code: RATIO_TABLES.code },
          { asks: "Use tables to compare ratios", code: RATIO_TABLES.code },
        ],
      },
      language: "en",
      lesson: paint,
      stage: "youngTeens",
    },
  },
];
