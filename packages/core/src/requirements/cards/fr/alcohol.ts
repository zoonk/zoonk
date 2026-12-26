import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";

const LAW: LawWithoutCourse["texts"][number] = {
  id: "service-public-permis-exploitation",
  name: "Permis d’exploitation",
  readOn: "2026-12-26",
  title: "Entreprendre Service Public, Licence et permis d’exploitation d’un débit de boissons",
  url: "https://entreprendre.service-public.gouv.fr/vosdroits/F22379",
};

const source = [{ article: "Permis d’exploitation", text: LAW.id }];

export const frAlcohol: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: source,
      id: "course",
      who: { en: "An approved school", fr: "Un organisme agréé" },
      words: {
        en: "The rules on serving alcohol, for the permit to run the place",
        fr: "Les règles sur la vente d’alcool, pour obtenir le permis d’exploitation",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: source, kind: "says", months: 120 }],
      first: [{ countedFrom: "newRole", from: source, kind: "says", limits: [{ days: 0 }] }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ from: source, kind: "says", minutes: 1200 }],
      reaches: [{ does: ["alcohol"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever runs the place", fr: "La personne qui exploite l’établissement" },
    },
  ],
  id: "fr-alcohol",
  languages: ["fr"],
  name: { en: "Permit to serve alcohol", fr: "Permis d’exploitation (alcool)" },
  online: [
    {
      from: source,
      kind: "says",
      words: {
        en: "Yes, live by video, over at least 3 days.",
        fr: "Oui, en visioconférence, sur 3 jours au moins.",
      },
    },
  ],
  places: [{ country: "FR" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: source,
        kind: "says",
        words: {
          en: "The permit itself, which is good for 10 years.",
          fr: "Le permis lui-même, valable 10 ans.",
        },
      },
    ],
  },
  subject: "alcohol",
  texts: [LAW],
  who: {
    from: source,
    words: {
      en: "Bars and restaurants in France that serve alcohol.",
      fr: "Les bars et les restaurants qui servent de l’alcool.",
    },
  },
});
