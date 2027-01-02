import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { NEW_YORK, NEW_YORK_CITY } from "./places";
import { OSHA_LADDERS, OSHA_SCAFFOLDS, OSHA_SITE } from "./texts/building-sites";
import { NYC_SITES } from "./texts/new-york";

export const usConstruction: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(b)(2)", text: OSHA_SITE.id }],
      id: "dangers",
      words: {
        en: "Seeing and avoiding what’s dangerous on your site, and the rules about it",
        es: "Ver y evitar lo peligroso en tu obra, y las normas sobre eso",
      },
    },
    {
      by: "person",
      from: [
        { article: "(a)", text: OSHA_LADDERS.id },
        { article: "(a)", text: OSHA_SCAFFOLDS.id },
        { article: "(b)", text: OSHA_SCAFFOLDS.id },
      ],
      id: "ladders",
      who: { en: "Somebody qualified to teach it", es: "Alguien calificado para enseñarlo" },
      words: {
        en: "Ladders, stairs and scaffolds, for whoever uses them",
        es: "Escaleras y andamios, para quien los usa",
      },
    },
    {
      by: "person",
      for: { groups: ["new-york-city", "supervisors"] },
      from: [
        { article: "Local Law 196 of 2017", text: NYC_SITES.id },
        { article: "Supervisors", text: NYC_SITES.id },
      ],
      id: "new-york-city",
      who: {
        en: "A school New York City approved",
        es: "Una escuela aprobada por la ciudad de Nueva York",
      },
      words: {
        en: "On sites with a safety plan and somebody in charge of safety, the city’s safety card",
        es: "En obras con un plan y alguien a cargo de la seguridad, la tarjeta de seguridad de la ciudad",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS)],
      first: [silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS)],
      from: [{ article: "(b)(2)", text: OSHA_SITE.id }],
      holds: [NOT_READ],
      id: "workers",
      lasts: [silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS)],
      starts: [
        {
          from: [
            { article: "(b)", text: OSHA_LADDERS.id },
            { article: "(c)", text: OSHA_SCAFFOLDS.id },
          ],
          kind: "says",
          words: {
            en: "Somebody can’t use a ladder or a scaffold safely anymore, or a scaffold brings a new danger",
            es: "Alguien ya no sabe usar una escalera o un andamio sin riesgo, o un andamio trae un peligro nuevo",
          },
        },
      ],
      who: { en: "Everybody on the site", es: "Toda la gente de la obra" },
    },
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          from: [
            { article: "Local Law 196 of 2017", text: NYC_SITES.id },
            { article: "Temporary card", text: NYC_SITES.id },
          ],
          kind: "says",
          limits: [{ days: 0 }],
          words: {
            en: "Whoever has the city’s temporary card has 6 months to finish.",
            es: "Quien tiene la tarjeta temporal de la ciudad tiene 6 meses para terminar.",
          },
        },
      ],
      from: [{ article: "Local Law 196 of 2017", text: NYC_SITES.id }],
      holds: [
        {
          from: [{ article: "How long a card is good", text: NYC_SITES.id }],
          kind: "says",
          months: 60,
        },
      ],
      id: "new-york-city",
      lasts: [
        {
          from: [{ article: "Local Law 196 of 2017", text: NYC_SITES.id }],
          kind: "says",
          minutes: 2400,
        },
      ],
      places: [NEW_YORK],
      starts: [NOT_READ],
      who: {
        en: "Whoever works on New York City’s bigger sites",
        es: "Quien trabaja en las obras más grandes de la ciudad de Nueva York",
      },
    },
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "Supervisors", text: NYC_SITES.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "Supervisors", text: NYC_SITES.id }],
      holds: [
        {
          from: [{ article: "How long a card is good", text: NYC_SITES.id }],
          kind: "says",
          months: 60,
        },
      ],
      id: "supervisors",
      lasts: [
        { from: [{ article: "Supervisors", text: NYC_SITES.id }], kind: "says", minutes: 3720 },
      ],
      places: [NEW_YORK],
      starts: [NOT_READ],
      who: {
        en: "Supervisors on New York City’s bigger sites",
        es: "Supervisores en las obras más grandes de la ciudad de Nueva York",
      },
    },
  ],
  id: "us-construction",
  languages: ["es"],
  name: { en: "Safety on a building site", es: "Seguridad en la obra" },
  online: [silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS)],
  places: [{ country: "US" }],
  proof: {
    keepFor: [silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS)],
    keeps: [
      {
        fields: [],
        for: { groups: ["new-york-city", "supervisors"], places: [NEW_YORK] },
        from: [{ article: "Local Law 196 of 2017", text: NYC_SITES.id }],
        kind: "says",
        words: {
          en: "Each person’s safety card from the city.",
          es: "La tarjeta de seguridad de la ciudad de cada persona.",
        },
      },
      silent(OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS),
    ],
  },
  subject: "construction",
  texts: [OSHA_SITE, OSHA_LADDERS, OSHA_SCAFFOLDS, NYC_SITES],
  who: {
    cities: [
      {
        from: [{ article: "Local Law 196 of 2017", text: NYC_SITES.id }],
        name: {
          en: "Safety on a building site, New York City",
          es: "Seguridad en la obra, ciudad de Nueva York",
        },
        place: NEW_YORK_CITY,
        words: {
          en: "On sites with a safety plan and somebody in charge of safety",
          es: "En obras con un plan y alguien a cargo de la seguridad",
        },
      },
    ],
    from: [{ article: "(b)(2)", text: OSHA_SITE.id }],
    words: {
      en: "Every company that builds, repairs or paints buildings.",
      es: "Toda empresa que construye, repara o pinta edificios.",
    },
  },
  work: ["buildingWork"],
});
