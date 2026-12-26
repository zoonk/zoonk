import { type Requirement } from "../../requirement-contract";
import { SAO_PAULO } from "./places";
import { CVS_3_NEXT, CVS_5, CVS_9, SP_CITY_FOOD } from "./texts/health-surveillance";

const state = (article: string) => ({ article, text: CVS_5.id });
const city = (article: string) => ({ article, text: SP_CITY_FOOD.id });

/** What the state and its capital ask of whoever is in charge of the food, beside the national rule. */
export const SAO_PAULO_FOOD_ASKS = [
  {
    by: "person",
    for: { groups: ["in-charge"], places: [SAO_PAULO] },
    from: [state("art. 17")],
    id: "sao-paulo-lead",
    who: {
      en: "A school or your city’s health inspectors",
      pt: "Uma escola ou a vigilância sanitária",
    },
    words: {
      en: "A course on good practices for the employee in charge",
      pt: "Um curso de boas práticas para o funcionário responsável",
    },
  },
  {
    by: "person",
    for: { groups: ["in-charge"], places: [SAO_PAULO] },
    from: [city("16.1.4")],
    id: "sao-paulo-city-lead",
    when: { en: "In the city of São Paulo", pt: "Na cidade de São Paulo" },
    who: {
      en: "Health inspectors, or a school the state or the Ministry of Education recognizes",
      pt: "A vigilância sanitária, ou uma escola reconhecida pelo MEC ou pelo estado",
    },
    words: {
      en: "Where the law doesn’t ask for a licensed professional: a course for the owner or whoever they pick, of 8 hours or more when it’s the health inspectors’",
      pt: "Onde a lei não exige um responsável técnico: um curso para o dono ou quem ele escolher, de 8 horas ou mais se for da vigilância",
    },
  },
] satisfies Requirement["asks"];

export const SAO_PAULO_FOOD_CHANGES = [
  {
    for: { places: [SAO_PAULO] },
    from: [
      { article: "art. 22", text: CVS_3_NEXT.id },
      { article: "art. 173", text: CVS_3_NEXT.id },
      { article: "art. 1º", text: CVS_9.id },
    ],
    inLessons: false,
    means: {
      en: "In the State of São Paulo, whoever handles food has to show a course on good practices of at least 8 hours. Our course is shorter, so it won’t be enough there.",
      pt: "No Estado de São Paulo, quem manipula alimentos precisa comprovar um curso de boas práticas de pelo menos 8 horas. O nosso é mais curto, então não vai bastar lá.",
    },
    since: "2027-02-01",
    words: {
      en: "February 1, 2027: São Paulo asks for 8 hours",
      pt: "1º de fevereiro de 2027: São Paulo passa a pedir 8 horas",
    },
  },
] satisfies Requirement["changes"];

export const SAO_PAULO_FOOD_CITIES = [
  {
    from: [city("16.1.4")],
    name: {
      en: "Handling food, city of São Paulo",
      pt: "Manipulação de alimentos, cidade de São Paulo",
    },
    place: { ...SAO_PAULO, city: "São Paulo" },
    words: {
      en: "The owner or whoever they pick, where the law doesn’t ask for a licensed professional",
      pt: "O dono ou quem ele escolher, onde a lei não exige um responsável técnico",
    },
  },
] satisfies Requirement["who"]["cities"];
