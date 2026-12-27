import { type HeardLessonContext } from "@zoonk/ai/tasks/schools/format-heard-lesson";

type Heard = HeardLessonContext & { language: string };

const SOUNDS_ITEM =
  "Comparar palavras, identificando semelhanças e diferenças entre sons de sílabas iniciais.";

/** Three subjects that have nothing in common, for children who don't read yet. */
export const HEARD_CONTEXTS = {
  adding: {
    canDo: "Find how many there are after adding one or two more",
    country: "US",
    curriculum: {
      items: [
        {
          code: "1.OA.A.1",
          examples: null,
          explanation: null,
          text: "Use addition and subtraction within 20 to solve word problems involving situations of adding to, taking from, putting together, taking apart, and comparing, with unknowns in all positions.",
        },
      ],
      parts: [
        {
          asks: "Use addition and subtraction within 20 to solve word problems involving situations of adding to,",
          code: "1.OA.A.1",
        },
      ],
    },
    description:
      "Put some more things with the ones that are there and find how many there are now.",
    language: "en",
    skills: ["Add by putting more things in a group"],
    title: "One more, two more",
  },
  plants: {
    canDo: "Decir qué necesita una planta para crecer",
    country: "MX",
    description: "Ver qué le pasa a una planta sin agua o sin luz, y qué necesita para crecer.",
    language: "es",
    skills: ["Reconocer lo que una planta necesita para vivir"],
    title: "Lo que necesita una planta",
  },
  sounds: {
    canDo: "Achar palavras que começam com o mesmo som",
    country: "BR",
    curriculum: {
      items: [{ code: "EF01LP09", examples: null, explanation: null, text: SOUNDS_ITEM }],
      parts: [{ asks: SOUNDS_ITEM, code: "EF01LP09" }],
    },
    description:
      "Ouvir o começo das palavras e achar as que começam com o mesmo som, com coisas do dia a dia.",
    language: "pt",
    skills: ["Comparar o som inicial das palavras"],
    title: "Palavras que começam igual",
  },
} satisfies Record<string, Heard>;
