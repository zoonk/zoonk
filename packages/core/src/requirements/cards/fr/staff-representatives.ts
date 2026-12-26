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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: source,
          kind: "says",
          months: "companySets",
          words: {
            en: "Every company in France with a CSE, the elected staff committee.",
            fr: "Toute entreprise qui a un CSE.",
          },
        },
      ],
      first: [{ kind: "notRead" }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ from: source, kind: "says", minutes: MINUTES }],
      reaches: [{ is: { hasCse: true } }],
      starts: [{ kind: "notRead" }],
      who: {
        en: "The people elected to the CSE, and its contact on harassment",
        fr: "Les élus du CSE et son référent harcèlement",
      },
    },
  ],
  id: "fr-staff-representatives",
  languages: ["fr"],
  name: { en: "Members of the CSE", fr: "Membres du CSE" },
  online: [{ kind: "notRead" }],
  places: [{ country: "FR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "staffRepresentatives",
  texts: [LAW],
  who: {
    from: source,
    words: {
      en: "Every company in France with a CSE, the elected staff committee.",
      fr: "Toute entreprise qui a un CSE.",
    },
  },
});
