import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_FALLS, OSHA_SITE_FALLS } from "./new-texts";

const source = (article: string) => ({ article, text: OSHA_FALLS.id });
const site = (article: string) => ({ article, text: OSHA_SITE_FALLS.id });
const TEACHER = { en: "Somebody qualified to teach it", es: "Alguien calificado para enseñarlo" };

export const usHeights: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("(a)(3)"), site("(a)(2)")],
      id: "dangers",
      who: TEACHER,
      words: {
        en: "Where people could fall, and how to avoid it",
        es: "Dónde se puede caer la gente, y cómo evitarlo",
      },
    },
    {
      by: "person",
      from: [source("(a)(3)(iii) and (iv)"), site("(a)(2)(iii)")],
      id: "equipment",
      who: TEACHER,
      words: {
        en: "Putting on, checking and hooking up the harness",
        es: "Ponerse, revisar y enganchar el arnés",
      },
    },
  ],
  id: "us-heights",
  languages: ["es"],
  name: { en: "Working up high", es: "Trabajo en alturas" },
  places: [{ country: "US" }],
  proof: {
    shows: [
      { fields: ["date", "personName"], for: { work: ["construction"] }, from: [site("(b)(1)")] },
    ],
    words: {
      en: "On building sites, a record with the person’s name, the day and the signature of the teacher or the employer. Elsewhere the rule names no document.",
      es: "En obras, una constancia con el nombre, el día y la firma de quien enseñó o del empleador. En otros lugares la norma no nombra un documento.",
    },
  },
  subject: "heights",
  texts: [OSHA_FALLS, OSHA_SITE_FALLS],
  when: {
    first: [{ countedFrom: "newRole", days: 0, from: [source("(a)(1)")] }],
    onChange: [
      {
        from: [source("(c)"), site("(c)")],
        words: {
          en: "The place or the equipment changes, or somebody forgot",
          es: "Cambia el lugar o el equipo, o alguien lo olvidó",
        },
      },
    ],
    words: {
      en: "Before the first time, and when the place or the equipment changes.",
      es: "Antes de la primera vez, y cuando cambia el lugar o el equipo.",
    },
  },
  who: {
    conditions: [{ work: ["heights"] }],
    from: [source("(a)(1)"), site("(a)(1)")],
    people: { en: "Whoever could fall", es: "Quien puede caerse" },
    words: {
      en: "Every company where somebody works with a harness or other equipment against falls, and every building site where somebody could fall.",
      es: "Toda empresa donde alguien trabaja con arnés u otro equipo contra caídas, y toda obra donde alguien puede caerse.",
    },
  },
});
