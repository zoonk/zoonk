import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_CHEMICALS } from "./texts/osha";

export const usChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(h)(3)", text: OSHA_CHEMICALS.id }],
      id: "dangers",
      words: {
        en: "What’s dangerous in the chemicals people use, how to notice it, and how to protect themselves",
        es: "Qué es peligroso en los químicos que la gente usa, cómo notarlo y cómo protegerse",
      },
    },
    {
      by: "lesson",
      from: [{ article: "(h)(3)(iv)", text: OSHA_CHEMICALS.id }],
      id: "labels",
      words: {
        en: "Reading the labels and the safety data sheets",
        es: "Leer las etiquetas y las hojas de datos de seguridad",
      },
    },
    {
      by: "lesson",
      from: [{ article: "(h)(2)(iii)", text: OSHA_CHEMICALS.id }],
      id: "where",
      words: {
        en: "Where your plan, your list of chemicals and the data sheets are",
        es: "Dónde están tu plan, la lista de químicos y las hojas de seguridad",
      },
    },
    {
      by: "company",
      from: [
        { article: "(e)", text: OSHA_CHEMICALS.id },
        { article: "(h)(2)(iii)", text: OSHA_CHEMICALS.id },
      ],
      id: "list",
      todo: {
        en: "Keep the list and the sheets at hand",
        es: "Tener a mano la lista y las hojas de seguridad",
      },
      words: {
        en: "A written plan, a list of your chemicals and a data sheet for each, where people can read them",
        es: "Un plan por escrito, la lista de tus químicos y una hoja de cada uno, donde la gente pueda leerlos",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [{ article: "(e)", text: OSHA_CHEMICALS.id }],
      kind: "says",
      words: {
        en: "A written plan on your chemicals",
        es: "Un plan por escrito sobre tus químicos",
      },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_CHEMICALS)],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(h)(1)", text: OSHA_CHEMICALS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(h)(1)", text: OSHA_CHEMICALS.id }],
      holds: [NOT_READ],
      id: "exposed",
      lasts: [silent(OSHA_CHEMICALS)],
      starts: [
        {
          from: [{ article: "(h)(1)", text: OSHA_CHEMICALS.id }],
          kind: "says",
          words: {
            en: "A chemical with a new danger arrives",
            es: "Llega un químico con un peligro nuevo",
          },
        },
      ],
      who: { en: "Whoever works with chemicals", es: "Quien trabaja con químicos" },
    },
  ],
  id: "us-chemicals",
  languages: ["es"],
  name: { en: "Chemicals at work", es: "Químicos en el trabajo" },
  online: [silent(OSHA_CHEMICALS)],
  places: [{ country: "US" }],
  proof: { keepFor: [silent(OSHA_CHEMICALS)], keeps: [silent(OSHA_CHEMICALS)] },
  subject: "chemicals",
  texts: [OSHA_CHEMICALS],
  who: {
    from: [
      { article: "(h)(1)", text: OSHA_CHEMICALS.id },
      { article: "(b)(6)(ix)", text: OSHA_CHEMICALS.id },
    ],
    leavesOut: [
      {
        from: [{ article: "(b)(6)(ix)", text: OSHA_CHEMICALS.id }],
        words: {
          en: "A product used the way and as much as at home",
          es: "Un producto que se usa igual y tanto como en casa",
        },
      },
    ],
    words: {
      en: "Every company whose people work with dangerous chemicals. Strong cleaners, paint, glue and hair products can be among them.",
      es: "Toda empresa cuyo personal trabaja con químicos peligrosos. Limpiadores fuertes, pintura, pegamento y productos para el cabello pueden serlo.",
    },
  },
  work: ["chemicals"],
});
