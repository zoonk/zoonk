import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_CHEMICALS } from "./new-texts";

const source = (article: string) => ({ article, text: OSHA_CHEMICALS.id });

export const usChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(h)(2) and (h)(3)")],
      id: "dangers",
      words: {
        en: "What’s dangerous in the chemicals people use, and how to protect themselves",
        es: "Qué es peligroso en los químicos que la gente usa, y cómo protegerse",
      },
    },
    {
      by: "lesson",
      from: [source("(h)(3)(iv)")],
      id: "labels",
      words: {
        en: "Reading the labels and the safety data sheets",
        es: "Leer las etiquetas y las hojas de datos de seguridad",
      },
    },
    {
      by: "company",
      from: [source("(e) and (g)")],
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
  id: "us-chemicals",
  languages: ["es"],
  name: { en: "Chemicals at work", es: "Químicos en el trabajo" },
  places: [{ country: "US" }],
  subject: "chemicals",
  texts: [OSHA_CHEMICALS],
  when: {
    first: [{ countedFrom: "newRole", days: 0, from: [source("(h)(1)")] }],
    onChange: [
      {
        from: [source("(h)(1)")],
        words: {
          en: "A chemical with a new danger arrives",
          es: "Llega un químico con un peligro nuevo",
        },
      },
    ],
    words: {
      en: "Before somebody starts working with them, and when a new danger arrives.",
      es: "Antes de que alguien empiece a trabajar con ellos, y cuando llega un peligro nuevo.",
    },
  },
  who: {
    conditions: [{ work: ["chemicals", "cleaning"] }],
    from: [source("(b)(1), (b)(2) and (h)(1)")],
    people: { en: "Whoever works with chemicals", es: "Quien trabaja con químicos" },
    words: {
      en: "Every company whose people work with dangerous chemicals. Strong cleaners, paint, glue and hair products can be among them: the label says so.",
      es: "Toda empresa cuyo personal trabaja con químicos peligrosos. Limpiadores fuertes, pintura, pegamento y productos para el cabello pueden serlo: lo dice la etiqueta.",
    },
  },
});
