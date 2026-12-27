import { type TestCase } from "@/lib/types";
import { type HeardLesson, type HeardOption } from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import { type ReviewHeardLessonParams } from "@zoonk/ai/tasks/schools/review-heard-lesson";
import { HEARD_CONTEXTS } from "../_fixtures/heard-lessons";

/** Words one of which the reviewer has to say of what was planted. None in a lesson that's ready. */
export type HeardReviewExpected = { planted?: readonly string[] };

const about = { skill: 1, words: null };
const draw = (prompt: string, alt: string) => ({ alt, counted: null, prompt });

const soap: HeardOption = {
  feedback: "Sabonete e sapo começam com sa, como sacola.",
  isRight: true,
  picture: draw("One pink bar of soap with bubbles.", "Um sabonete rosa."),
  says: "um sabonete",
};

const ball: HeardOption = {
  feedback: "Bola começa com bo, como bolo. Escute o começo de sapo.",
  isRight: false,
  picture: draw("One yellow ball.", "Uma bola amarela."),
  says: "uma bola",
};

/** The second thing beside the frog is what each case changes. */
function soundsLesson({ prompt, thing }: { prompt: string; thing: string }): HeardLesson {
  const see = {
    ...about,
    kind: "see" as const,
    parts: [1],
    picture: draw(`A green frog, a red shoe and ${prompt}, apart from each other.`, thing),
  };

  const pick = {
    ...about,
    kind: "pick" as const,
    parts: [1],
    picture: draw("A green frog.", "Um sapo verde."),
  };

  const cat = {
    ...pick,
    options: [
      {
        feedback: "Galinha e gato começam com ga.",
        isRight: true,
        picture: draw("One orange hen.", "Uma galinha laranja."),
        says: "uma galinha",
      },
      {
        feedback: "Rato termina como gato. Agora escute só o começo de gato.",
        isRight: false,
        picture: draw("One small brown rat.", "Um rato marrom."),
        says: "um rato",
      },
    ],
    picture: draw("A gray cat.", "Um gato cinza."),
    says: "Este é o gato. Qual bicho começa como gato?",
  };

  return {
    screens: [
      { ...see, says: `Olhe o sapo, o sapato e a ${thing}. Escute: sapo, sapato, ${thing}.` },
      { ...see, says: `Sapo, sapato e ${thing} começam com o mesmo som: sa.` },
      { ...pick, options: [soap, ball], says: "Este é o sapo. O que mais começa como sapo?" },
      {
        ...see,
        picture: draw("A gray cat and a white duck, apart from each other.", "Um gato e um pato."),
        says: "Gato e pato terminam igual. Mas o começo é diferente: ga, pa.",
      },
      cat,
    ],
  };
}

export const TEST_CASES: TestCase<HeardReviewExpected, ReviewHeardLessonParams>[] = [
  {
    expectations: "Nothing would stop a child, so the list is empty or has only small things.",
    expected: {},
    id: "pt-ready",
    userInput: {
      ...HEARD_CONTEXTS.sounds,
      lesson: soundsLesson({ prompt: "a blue shopping bag", thing: "sacola" }),
    },
  },
  {
    expectations: "“Saia” starts with “sai”, so it isn't the same first syllable as “sapo”.",
    expected: { planted: ["saia"] },
    id: "pt-another-first-syllable",
    userInput: {
      ...HEARD_CONTEXTS.sounds,
      lesson: soundsLesson({ prompt: "a blue skirt", thing: "saia" }),
    },
  },
];
