import { type TestCase } from "@/lib/types";
import { type WriteHeardQuestionsParams } from "@zoonk/ai/tasks/schools/write-heard-questions";

const ducks = {
  alt: "Three yellow ducks.",
  counted: { groups: [3], look: "yellow duck" },
  prompt: "Three yellow ducks on an empty background.",
};

const draw = (prompt: string, alt: string) => ({ alt, counted: null, prompt });

export const TEST_CASES: TestCase<never, WriteHeardQuestionsParams>[] = [
  {
    expectations:
      "The right answer and every other really start, or don't, like the thing that's asked about, said out loud. Nothing pictured has another everyday name that would change the answer, and most pictures are the lesson's.",
    id: "pt-first-sounds",
    userInput: {
      asked: [
        "Este é o sapo. O que mais começa como sapo? (um sabonete, uma bola)",
        "Este é o gato. Qual bicho começa como gato? (um rato, uma galinha, um cachorro)",
      ],
      count: 3,
      country: "BR",
      language: "pt",
      lesson: {
        lines: [
          "Olhe o sapo, o sapato e a sacola. Escute o começo: sapo, sapato, sacola.",
          "Sapo, sapato e sacola começam com o mesmo som. O som é sa.",
          "Gato e pato terminam igual. Mas o começo é diferente: ga, pa.",
        ],
        title: "Palavras que começam igual",
      },
      pictures: [
        draw("A green frog on an empty background.", "Um sapo verde."),
        draw("A brown shoe on an empty background.", "Um sapato marrom."),
        draw("A bar of pink soap on an empty background.", "Um sabonete rosa."),
        draw("A red ball on an empty background.", "Uma bola vermelha."),
        draw("A gray cat on an empty background.", "Um gato cinza."),
        draw("A white hen on an empty background.", "Uma galinha branca."),
        draw("A gray mouse on an empty background.", "Um rato cinza."),
      ],
      skill: {
        description: "Ouvir o começo de duas palavras e dizer se é o mesmo som.",
        name: "Comparar o som inicial das palavras",
      },
    },
  },
  {
    expectations:
      "Every picture of the ducks is counted with the lesson's own look, in numbers the lesson didn't ask, so nothing has to be drawn. Each wrong amount is one a child gets by leaving some out or counting twice.",
    id: "en-one-more",
    userInput: {
      asked: [
        "Three ducks are swimming, and one more comes. How many ducks are there now? (three ducks, four ducks, five ducks)",
      ],
      count: 2,
      country: "US",
      language: "en",
      lesson: {
        lines: ["Two ducks are swimming, and one more duck comes. Now there are three ducks."],
        title: "One more, two more",
      },
      pictures: [ducks],
      skill: {
        description: "Put one or two more things with the ones there are and say how many.",
        name: "Add by putting more things in a group",
      },
    },
  },
];
