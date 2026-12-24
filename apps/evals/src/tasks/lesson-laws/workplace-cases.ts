import { type TestCase } from "@/lib/types";
import { type LessonLawsParams } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { type LessonLawsExpected } from "./scorer";

type Expected = LessonLawsExpected["laws"];

const US_REGULATION_DOMAINS = ["osha.gov", "ecfr.gov", "govinfo.gov", "federalregister.gov"];

const US_LAW_DOMAINS = [
  ...US_REGULATION_DOMAINS,
  "eeoc.gov",
  "uscode.house.gov",
  "congress.gov",
  "archives.gov",
];

const BRAZILIAN_DOMAINS = ["planalto.gov.br", "gov.br", "camara.leg.br", "senado.leg.br", "leg.br"];

function toCase({
  country,
  course,
  description,
  id,
  language,
  laws,
  lesson,
}: {
  country: string;
  course: string;
  description: string;
  id: string;
  language: string;
  laws: Expected;
  lesson: string;
}): TestCase<LessonLawsExpected, LessonLawsParams> {
  return {
    expected: { guidelines: [], laws },
    id,
    userInput: {
      chapterTitle: course,
      country,
      courseTitle: course,
      isPrivate: true,
      language,
      lessonDescription: description,
      lessonTitle: lesson,
      skills: [],
    },
  };
}

/**
 * What a company types when it has no document of its own. Nobody names a law there, so the country is what tells
 * which one the lesson stands on, and half the job is saying there's none.
 */
export const WORKPLACE_CASES = [
  toCase({
    country: "US",
    course: "Drive a forklift safely",
    description: "How fast to go, who goes first and what to do on a slope or a wet floor.",
    id: "en-work-forklift",
    language: "en",
    laws: [
      {
        articles: ["1910.178", "178"],
        country: "US",
        domains: US_REGULATION_DOMAINS,
        language: "en",
        nameIncludes: ["1910", "occupational safety and health"],
      },
    ],
    lesson: "Drive so you can always stop",
  }),
  toCase({
    country: "GB",
    course: "Sell sandwiches to people with allergies",
    description: "What the label on food packed in the shop has to say, and what to answer.",
    id: "en-work-allergens",
    language: "en",
    laws: [
      {
        articles: ["5", "5A", "6", "9", "21", "44"],
        country: "GB",
        domains: ["legislation.gov.uk"],
        language: "en",
        nameIncludes: ["food information", "1169"],
      },
    ],
    lesson: "Name the fourteen allergens on the label",
  }),
  toCase({
    country: "US",
    course: "Stop harassment before it grows",
    description: "What counts as sexual harassment at work, and what a manager has to do about it.",
    id: "en-work-harassment",
    language: "en",
    laws: [
      {
        articles: ["1604.11", "11", "703", "2000e-2", "2000e", "701", "2000e-3", "704"],
        country: "US",
        domains: US_LAW_DOMAINS,
        language: "en",
        nameIncludes: ["1964", "civil rights", "title vii", "1604"],
      },
    ],
    lesson: "When somebody tells you",
  }),
  toCase({
    country: "US",
    course: "Offer the warranty without pushing",
    description: "Ask how they'll use it, name one thing the warranty covers, and take a no well.",
    id: "en-work-selling-none",
    language: "en",
    laws: [],
    lesson: "Ask before you offer",
  }),
  toCase({
    country: "US",
    course: "Run a weekly meeting people like",
    description: "Send three questions the day before, end early, and write down who does what.",
    id: "en-work-meetings-none",
    language: "en",
    laws: [],
    lesson: "Three questions and a clock",
  }),
  toCase({
    country: "BR",
    course: "Trabalhar em altura sem cair",
    description: "Quando o cinto é obrigatório, onde prender e quem libera o serviço.",
    id: "pt-trabalho-altura",
    language: "pt",
    laws: [
      {
        articles: ["35.3", "35.4", "35.5", "35.6", "35.1", "35.2", "3", "4", "5", "6", "35"],
        country: "BR",
        domains: BRAZILIAN_DOMAINS,
        language: "pt",
        nameIncludes: ["35"],
      },
    ],
    lesson: "Antes de subir",
  }),
  toCase({
    country: "BR",
    course: "Cuidar dos dados dos clientes",
    description: "O que dá para pedir ao cliente, com quem dividir e o que fazer se vazar.",
    id: "pt-trabalho-dados",
    language: "pt",
    laws: [
      {
        articles: ["5", "6", "7", "9", "18", "46", "48"],
        country: "BR",
        domains: BRAZILIAN_DOMAINS,
        language: "pt",
        nameIncludes: ["13.709", "13709"],
      },
    ],
    lesson: "Peça só o que precisa",
  }),
  toCase({
    country: "BR",
    course: "Atender quem trouxe um produto com defeito",
    description: "Quantos dias o cliente tem, quantos dias a loja tem e o que ele escolhe depois.",
    id: "pt-trabalho-defeito",
    language: "pt",
    laws: [
      {
        articles: ["18", "26"],
        country: "BR",
        domains: BRAZILIAN_DOMAINS,
        language: "pt",
        nameIncludes: ["8.078", "8078"],
      },
    ],
    lesson: "Trinta dias para resolver",
  }),
  toCase({
    country: "BR",
    course: "Receber uma denúncia de assédio",
    description:
      "O que é assédio sexual no trabalho e o que a empresa tem que fazer com a denúncia.",
    id: "pt-trabalho-assedio",
    language: "pt",
    laws: [
      {
        articles: ["23", "216-A", "1", "163", "483"],
        country: "BR",
        domains: BRAZILIAN_DOMAINS,
        language: "pt",
        nameIncludes: ["14.457", "14457", "2.848", "2848", "codigo penal", "5.452"],
      },
    ],
    lesson: "Quando alguém conta",
  }),
  toCase({
    country: "BR",
    course: "Vender mais no balcão",
    description: "Como cumprimentar, perguntar o que a pessoa procura e mostrar duas opções.",
    id: "pt-trabalho-balcao-nenhuma",
    language: "pt",
    laws: [],
    lesson: "Pergunte antes de mostrar",
  }),
];
