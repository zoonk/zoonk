import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";

const LAW: LawWithoutCourse["texts"][number] = {
  id: "code-du-travail-l2315-18",
  name: "Code du travail L2315-18",
  readOn: "2026-12-26",
  title: "Code du travail, article L2315-18",
  url: "https://code.travail.gouv.fr/code-du-travail/l2315-18",
};

const source = [{ article: "L2315-18", text: LAW.id }];
const HOURS_A_DAY = 7;
const DAYS = 5;
const MINUTES = DAYS * HOURS_A_DAY * 60;

export const frStaffRepresentatives: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: source,
      id: "course",
      who: { en: "A training organization", fr: "Un organisme de formation" },
      words: {
        en: "Health, safety and working conditions, to do their part in the CSE",
        fr: "La santé, la sécurité et les conditions de travail, pour jouer leur rôle au CSE",
      },
    },
  ],
  id: "fr-staff-representatives",
  languages: ["fr"],
  name: { en: "Members of the CSE", fr: "Membres du CSE" },
  places: [{ country: "FR" }],
  subject: "staffRepresentatives",
  texts: [LAW],
  time: {
    minimum: [{ from: source, minutes: MINUTES }],
    words: {
      en: "5 days in a first term. Less when somebody is elected again.",
      fr: "5 jours lors du premier mandat. Moins en cas de réélection.",
    },
  },
  when: { words: { en: "In each term.", fr: "À chaque mandat." } },
  who: {
    conditions: [{ company: "hasCse" }],
    from: source,
    people: {
      en: "The people elected to the CSE, and its contact on harassment",
      fr: "Les élus du CSE et son référent harcèlement",
    },
    words: {
      en: "Every company in France with a CSE, the elected staff committee.",
      fr: "Toute entreprise qui a un CSE.",
    },
  },
});
