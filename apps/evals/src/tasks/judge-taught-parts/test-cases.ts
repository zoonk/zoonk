import { type TestCase } from "@/lib/types";
import { type JudgeTaughtPartsParams } from "@zoonk/ai/tasks/schools/judge-taught-parts";
import lessons from "../_fixtures/drawn-school-lessons.json";
import { SCHOOL_ITEMS } from "../_fixtures/school-items";

/** Whether the lesson teaches each part, in order. */
export type TaughtPartsExpected = { taught: readonly boolean[] };

const { "equal-fractions": fractions, "repeat-while-free": repeating, "seat-belt": belt } = lessons;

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
];
