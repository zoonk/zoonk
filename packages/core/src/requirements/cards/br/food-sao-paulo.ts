import { type Requirement } from "../../requirement-contract";
import { SAO_PAULO, SAO_PAULO_CITY } from "./places";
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
      en: "In São Paulo, a course on good practices for the employee in charge, when it isn’t the owner",
      pt: "Em São Paulo, um curso de boas práticas para quem é responsável, quando não é o dono",
    },
  },
  {
    by: "person",
    for: { groups: ["in-charge"], places: [SAO_PAULO_CITY] },
    from: [city("16.1.4"), city("16.1.2")],
    id: "sao-paulo-city-lead",
    who: {
      en: "The city’s health inspectors, or a school the state or the Ministry of Education recognizes",
      pt: "A vigilância em saúde da cidade, ou uma escola reconhecida pelo MEC ou pelo estado",
    },
    words: {
      en: "In the city of São Paulo, in a small company: a course of 8 hours or more for the owner or whoever they pick",
      pt: "Na cidade de São Paulo, em empresa pequena: um curso de 8 horas ou mais para o dono ou quem ele escolher",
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
