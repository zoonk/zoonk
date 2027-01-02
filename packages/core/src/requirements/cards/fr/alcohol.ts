import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { FRANCE_ALCOHOL } from "./texts";

const page = (article: string) => ({ article, text: FRANCE_ALCOHOL.id });

const PERMIT = page("Permis d’exploitation");
const RENEWAL = page("Permis d’exploitation, renouvellement");
const NIGHT = page("Vente à emporter la nuit");
const GUEST_ROOMS = page("Chambres d'hôtes");

/** A permit is handed in with the declaration, for a bar and for sales at night alike. */
const BEFORE_DECLARING: LawGroup["first"] = [
  {
    countedFrom: "event",
    from: [
      page("Permis d’exploitation, avant l’ouverture"),
      page("Vente à emporter la nuit, déclaration"),
    ],
    kind: "says",
    limits: [],
    words: {
      en: "Before you declare the place, so at least 15 days before you open.",
      fr: "Avant la déclaration d’ouverture, donc au moins 15 jours avant d’ouvrir.",
    },
  },
];

const RUNS_A_BAR = { groups: ["them"] };

export const frAlcohol: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      for: RUNS_A_BAR,
      from: [PERMIT],
      id: "course",
      who: { en: "An approved school", fr: "Un organisme agréé" },
      words: {
        en: "The rules on serving alcohol, for the permit to run the place (permis d’exploitation)",
        fr: "Les règles d’un débit de boissons, pour obtenir le permis d’exploitation",
      },
    },
    {
      by: "person",
      for: { groups: ["night"] },
      from: [NIGHT],
      id: "night",
      who: { en: "An approved school", fr: "Un organisme agréé" },
      words: {
        en: "The rules on selling alcohol to take away at night, for a permit of its own",
        fr: "Les règles de la vente à emporter la nuit, pour obtenir le permis de vente",
      },
    },
    {
      by: "company",
      from: [page("Permis d’exploitation, avant l’ouverture"), page("Déclaration, où et quand")],
      id: "declare",
      todo: {
        en: "Declare it to the town hall or the prefecture",
        fr: "Faire la déclaration en mairie ou en préfecture",
      },
      words: {
        en: "A declaration at least 15 days before you open, take over or move (a month after a death), with your permit. In Paris and Alsace-Moselle it goes to the prefecture",
        fr: "Une déclaration au moins 15 jours avant l’ouverture, la reprise ou le déménagement (un mois après un décès), avec le permis. À Paris et en Alsace-Moselle, elle se fait en préfecture",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(FRANCE_ALCOHOL)],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [PERMIT, RENEWAL],
          kind: "says",
          months: 120,
          words: { en: "Then a course of 6 hours.", fr: "Avec alors une formation de 6 heures." },
        },
      ],
      first: BEFORE_DECLARING,
      from: [PERMIT],
      holds: [{ from: [PERMIT], kind: "says", months: 120 }],
      id: "them",
      lasts: [
        {
          from: [PERMIT, GUEST_ROOMS],
          kind: "says",
          minutes: 1200,
          words: {
            en: "Over at least 3 days. Whoever rents guest rooms: 7 hours. We haven’t read the shorter course for long experience.",
            fr: "Sur au moins 3 jours. Pour les loueurs de chambres d’hôtes : 7 heures. Nous n’avons pas lu la règle, plus courte, pour une longue expérience.",
          },
        },
      ],
      starts: [silent(FRANCE_ALCOHOL)],
      who: {
        en: "Whoever runs a place where people drink alcohol",
        fr: "La personne qui exploite un lieu où l’on consomme de l’alcool sur place",
      },
    },
    {
      again: [NOT_READ],
      first: BEFORE_DECLARING,
      from: [NIGHT],
      holds: [NOT_READ],
      id: "night",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: {
        en: "Whoever runs a shop that sells alcohol to take away between 10 pm and 8 am",
        fr: "La personne qui exploite un commerce vendant de l’alcool à emporter entre 22 h et 8 h",
      },
    },
  ],
  id: "fr-alcohol",
  languages: ["fr"],
  name: { en: "Permit to serve alcohol", fr: "Permis d’exploitation (alcool)" },
  online: [
    {
      for: RUNS_A_BAR,
      from: [PERMIT],
      kind: "says",
      words: {
        en: "Yes, live by video, when the school offers it.",
        fr: "Oui, en visioconférence, si l’organisme le propose.",
      },
    },
    NOT_READ,
  ],
  places: [{ country: "FR" }],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        from: [PERMIT, page("Déclaration, où et quand")],
        kind: "says",
        words: {
          en: "The receipt of your declaration, and for a bar or restaurant its permit, good for 10 years.",
          fr: "Le récépissé de votre déclaration et, pour un bar ou un restaurant, le permis, valable 10 ans.",
        },
      },
    ],
  },
  subject: "alcohol",
  texts: [FRANCE_ALCOHOL],
  who: {
    from: [PERMIT, NIGHT],
    line: [
      {
        words: {
          en: "Where people drink alcohol, and shops that sell it at night",
          fr: "Là où l’on boit de l’alcool, et les magasins qui en vendent la nuit",
        },
      },
    ],
    words: {
      en: "Bars, restaurants and other places in France where people drink alcohol. A shop that sells it to take away needs a permit only for sales at night.",
      fr: "Les bars, les restaurants et les autres lieux où l’on consomme de l’alcool sur place. Un commerce qui le vend à emporter n’a besoin d’un permis que pour la vente de nuit.",
    },
  },
  work: ["alcohol"],
});
