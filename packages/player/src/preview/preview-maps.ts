import { regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import {
  HUMAN_DEVELOPMENT_MAP,
  LITERACY_MAP,
  TIME_ZONES_MAP,
  brazilRegionsMapFixture,
} from "@zoonk/testing/fixtures/map-visuals";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { type PreviewEntry, entry } from "./preview-entry";
import { activityStep, contentStep, explanationStep } from "./preview-steps";

const LITERACY_TEXT =
  "Em 2022, 7 em cada 100 brasileiros com 15 anos ou mais não sabiam ler nem escrever. Essa taxa muda muito de um estado para outro.";

const REGIONS = [
  ["north", "Norte"],
  ["northeast", "Nordeste"],
  ["midwest", "Centro-Oeste"],
  ["southeast", "Sudeste"],
] as const;

/** @internal Browser tests build the same question. */
export function regionsCheckContent({
  answer,
  question,
  visual,
}: {
  answer: (typeof REGIONS)[number][0];
  question: string;
  visual: object;
}) {
  return {
    ...playableStepContent.check,
    context: undefined,
    options: REGIONS.map(([id, text]) => ({
      id,
      isCorrect: id === answer,
      reason: id === answer ? "É o que o mapa mostra." : "Confira a legenda do mapa.",
      text,
    })),
    question,
    visual,
  };
}

export const mapEntries: PreviewEntry[] = [
  entry({
    group: "Lesson screens",
    id: "explanation-map",
    label: "Explanation with a map of ranges",
    screen: (id) =>
      explanationStep(
        { text: LITERACY_TEXT, title: "Onde mais se lê menos", visual: LITERACY_MAP },
        { id },
      ),
  }),
  entry({
    group: "Lesson screens",
    id: "explanation-map-unnumbered",
    label: "Explanation with a map of unnumbered ranges",
    screen: (id) =>
      explanationStep(
        {
          text: "O IDH junta renda, educação e saúde. Só dois estados chegam à faixa mais alta.",
          title: "Desenvolvimento desigual",
          visual: HUMAN_DEVELOPMENT_MAP,
        },
        { id },
      ),
  }),
  entry({
    group: "Lesson screens",
    id: "explanation-map-categories",
    label: "Explanation with a map of categories",
    screen: (id) =>
      explanationStep(
        {
          text: "Quando é meio-dia em Nova York, no horário de verão, ainda são 6 da manhã no Havaí.",
          title: "Seis horas num só país",
          visual: TIME_ZONES_MAP,
        },
        { id },
      ),
  }),
  entry({
    group: "Lesson screens",
    id: "check-map",
    label: "Question on a map",
    screen: (id) =>
      contentStep("check", {
        content: regionsCheckContent({
          answer: "northeast",
          question: "Em qual região ficam todos os estados com taxa acima de 15%?",
          visual: LITERACY_MAP,
        }),
        id,
      }),
  }),
  entry({
    group: "Lesson screens",
    id: "check-map-regions",
    label: "Question on a map of regions",
    screen: (id) =>
      contentStep("check", {
        content: regionsCheckContent({
          answer: "northeast",
          question: "Em qual região a taxa passa de 10%?",
          visual: brazilRegionsMapFixture(),
        }),
        id,
      }),
  }),
  entry({
    group: "Practice",
    id: "practice-map-regions",
    label: "A region to find on a map",
    screen: (id) => activityStep({ content: regionPractice, id }),
  }),
];
