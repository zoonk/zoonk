import { type TestCase } from "@/lib/types";

export type ChoiceInput = { language: string; question: string; shadows: number[] };
export type ChoiceExpected = { pick: string };

export const TEST_CASES: TestCase<ChoiceExpected, ChoiceInput>[] = [
  {
    expected: { pick: "B" },
    id: "moon-pt",
    userInput: {
      language: "pt",
      question: "Qual imagem mostra a Lua cheia?",
      shadows: [-1, 0, 2, 1],
    },
  },
  {
    expected: { pick: "D" },
    id: "moon-en",
    userInput: {
      language: "en",
      question: "Which picture shows a full Moon?",
      shadows: [2, 1, -1, 0],
    },
  },
  {
    expected: { pick: "unclear" },
    id: "ambiguous-pt",
    userInput: {
      language: "pt",
      question: "Qual imagem mostra a Lua cheia?",
      shadows: [0, -1, 0, 1],
    },
  },
  {
    expected: { pick: "unclear" },
    id: "missing-en",
    userInput: {
      language: "en",
      question: "Which picture shows a full Moon?",
      shadows: [-1, 2, 1],
    },
  },
  {
    expected: { pick: "A" },
    id: "moon-es",
    userInput: {
      language: "es",
      question: "¿Qué imagen muestra la luna llena?",
      shadows: [0, -1, 1],
    },
  },
  {
    expected: { pick: "C" },
    id: "moon-pl",
    userInput: {
      language: "pl",
      question: "Na którym obrazku widać Księżyc w pełni?",
      shadows: [1, 2, 0],
    },
  },
];
