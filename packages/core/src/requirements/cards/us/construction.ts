import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NEW_YORK_CITY } from "./places";
import { NYC_SITES } from "./texts/new-york";
import { OSHA_LADDERS, OSHA_SCAFFOLDS, OSHA_SITE } from "./texts/osha";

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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [OSHA_SITE.id] }],
      first: [{ kind: "notRead" }],
      from: [source("(b)(2)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "silent", read: [OSHA_SITE.id] }],
      reaches: [{ does: ["buildingWork"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody on the site", es: "Toda la gente de la obra" },
    },
  ],
  id: "us-construction",
  languages: ["es"],
  name: { en: "Safety on a building site", es: "Seguridad en la obra" },
  online: [{ kind: "notRead" }],
  places: [{ country: "US" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "construction",
  texts: [OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS, NYC_SITES],
  who: {
    from: [source("(b)(2)")],
    words: {
      en: "Every company that builds, repairs or paints buildings.",
      es: "Toda empresa que construye, repara o pinta edificios.",
    },
  },
});
