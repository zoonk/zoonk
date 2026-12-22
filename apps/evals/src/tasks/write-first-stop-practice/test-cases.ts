import { type TestCase } from "@/lib/types";
import { type WriteFirstStopPracticeParams } from "@zoonk/ai/tasks/brands/write-first-stop-practice";

const EXPECTATIONS = "Every question has one right answer, found in the explanation.";

export const TEST_CASES: TestCase<undefined, WriteFirstStopPracticeParams>[] = [
  {
    expectations: EXPECTATIONS,
    id: "en-no-shows",
    userInput: {
      explanation: {
        recap: [
          "One week had three times the usual no-shows.",
          "People forget a meeting they booked long ago.",
          "A message just before it brings them back.",
        ],
        screens: [
          {
            image: null,
            text: "Most weeks about 10 of your 40 bookings don't show. In the week of Nov 16 it was 31 of 38.",
            title: "One week broke",
          },
          {
            image: null,
            text: "A booking made weeks ahead is easy to forget. Nothing between booking and meeting reminds the person it exists.",
            title: "Why they forget",
          },
          {
            image: null,
            text: "A reminder the day before gives them time to come or to cancel, so you can offer that hour to someone else.",
            title: "What brings them back",
          },
        ],
        title: "Your empty hours",
      },
      language: "en",
    },
  },
  {
    expectations: EXPECTATIONS,
    id: "pt-manteiga",
    userInput: {
      explanation: {
        recap: [
          "No sábado você usa mais que o dobro de sexta.",
          "Comprar pela média dos dias deixa faltar no sábado.",
          "Contar na sexta mostra o que falta a tempo.",
        ],
        screens: [
          {
            image: null,
            text: "De segunda a quarta saem uns 4,5 kg de manteiga por dia. No sábado saíram 21,5 kg, e 17 pedidos ficaram sem.",
            title: "O seu sábado",
          },
          {
            image: null,
            text: "Se a compra segue um dia comum, ela cobre a semana mas não o sábado.",
            title: "Por que falta",
          },
          {
            image: null,
            text: "Uma contagem na sexta de manhã ainda dá tempo de comprar. No sábado já é tarde.",
            title: "A hora de contar",
          },
        ],
        title: "Sábado sem manteiga",
      },
      language: "pt",
    },
  },
];
