import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NYC_SITES, OSHA_LADDERS, OSHA_SCAFFOLDS, OSHA_SITE } from "./new-texts";
import { NEW_YORK_CITY } from "./places";

const source = (article: string) => ({ article, text: OSHA_SITE.id });
const TEACHER = { en: "Somebody qualified to teach it", es: "Alguien calificado para enseñarlo" };

export const usConstruction: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(b)(2)")],
      id: "dangers",
      words: {
        en: "Seeing and avoiding what’s dangerous on your site, and the rules about it",
        es: "Ver y evitar lo peligroso en tu obra, y las normas sobre eso",
      },
    },
    {
      by: "person",
      from: [
        { article: "(a)(1)", text: OSHA_LADDERS.id },
        { article: "(a) and (b)", text: OSHA_SCAFFOLDS.id },
      ],
      id: "ladders",
      who: TEACHER,
      words: {
        en: "Ladders, stairs and scaffolds, for whoever uses them",
        es: "Escaleras y andamios, para quien los usa",
      },
    },
    {
      by: "person",
      for: { places: [NEW_YORK_CITY] },
      from: [{ article: "Workers and supervisors", text: NYC_SITES.id }],
      id: "new-york-city",
      who: {
        en: "A school New York City approved",
        es: "Una escuela aprobada por la ciudad de Nueva York",
      },
      words: {
        en: "On New York City’s bigger sites, the city’s safety card: 40 hours for workers, 62 for supervisors",
        es: "En las obras más grandes de la ciudad de Nueva York, la tarjeta de seguridad: 40 horas para trabajadores, 62 para supervisores",
      },
    },
  ],
  id: "us-construction",
  languages: ["es"],
  name: { en: "Safety on a building site", es: "Seguridad en la obra" },
  places: [{ country: "US" }],
  subject: "construction",
  texts: [OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS, NYC_SITES],
  time: {
    words: {
      en: "The national rule sets no hours. New York City’s bigger sites do: 40 for workers, 62 for supervisors.",
      es: "La norma nacional no fija horas. Las obras más grandes de la ciudad de Nueva York sí: 40 para trabajadores, 62 para supervisores.",
    },
  },
  when: {
    words: {
      en: "The national rule gives no interval.",
      es: "La norma nacional no dice cada cuánto.",
    },
  },
  who: {
    conditions: [{ work: ["construction"] }],
    from: [source("(b)(2)")],
    people: { en: "Everybody on the site", es: "Toda la gente de la obra" },
    words: {
      en: "Every company that builds, repairs or paints buildings.",
      es: "Toda empresa que construye, repara o pinta edificios.",
    },
  },
});
