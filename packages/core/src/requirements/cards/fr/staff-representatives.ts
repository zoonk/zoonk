import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import {
  FRANCE_COMMITTEE,
  FRANCE_COMMITTEE_AGAIN,
  FRANCE_COMMITTEE_PROOF,
  FRANCE_COMMITTEE_WHEN,
  FRANCE_COMMITTEE_WHO,
} from "./texts";

const committee = (article: string) => ({ article, text: FRANCE_COMMITTEE.id });

const AGAIN: LawGroup["again"] = [
  {
    from: [{ article: "L2315-17", text: FRANCE_COMMITTEE_AGAIN.id }],
    kind: "says",
    months: "inWords",
    words: {
      en: "After four years in office, in a row or not.",
      fr: "Après quatre ans de mandat, consécutifs ou non.",
    },
  },
];

export const frStaffRepresentatives: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [committee("L2315-18"), { article: "R2315-12", text: FRANCE_COMMITTEE_WHO.id }],
      id: "course",
      who: {
        en: "A school approved by the ministry or the region",
        fr: "Un organisme agréé par le préfet de région ou inscrit sur la liste du ministère",
      },
      words: {
        en: "Health, safety and working conditions, to do their part in the CSE",
        fr: "La santé, la sécurité et les conditions de travail, pour jouer leur rôle au CSE",
      },
    },
    {
      by: "company",
      from: [committee("L2315-18, dernier alinéa")],
      id: "pay",
      todo: { en: "Pay for the course", fr: "Payer la formation" },
      words: { en: "The employer pays for it", fr: "L’employeur prend la formation en charge" },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: AGAIN,
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "R2315-10", text: FRANCE_COMMITTEE_WHEN.id }],
          kind: "says",
          limits: [],
          words: { en: "As soon as they’re first elected.", fr: "Dès la première désignation." },
        },
      ],
      from: [committee("L2315-18")],
      holds: [NOT_READ],
      id: "them",
      lasts: [
        {
          from: [committee("L2315-18")],
          kind: "says",
          minutes: "inWords",
          words: { en: "At least five days.", fr: "Au moins cinq jours." },
        },
      ],
      reaches: [{ is: { hasCse: true } }],
      starts: [NOT_READ],
      who: {
        en: "People elected to the CSE for the first time, and its contact on harassment",
        fr: "Les élus du CSE lors de leur premier mandat, et le référent harcèlement",
      },
    },
    {
      again: AGAIN,
      first: [NOT_READ],
      from: [committee("L2315-18, 1°"), committee("L2315-18, 2°")],
      holds: [NOT_READ],
      id: "elected-again",
      lasts: [
        {
          from: [committee("L2315-18, 1°")],
          kind: "says",
          minutes: "inWords",
          words: { en: "At least three days.", fr: "Au moins trois jours." },
        },
      ],
      reaches: [{ is: { hasCse: true } }],
      starts: [NOT_READ],
      who: {
        en: "People elected to the CSE again. From 300 employees, not those on its health and safety commission (CSSCT)",
        fr: "Les élus du CSE dont le mandat est renouvelé. Dès 300 salariés, sauf ceux qui siègent à la CSSCT",
      },
    },
    {
      again: AGAIN,
      first: [NOT_READ],
      from: [committee("L2315-18, 2°")],
      holds: [NOT_READ],
      id: "safety-commission",
      lasts: [
        {
          from: [committee("L2315-18, 2°")],
          kind: "says",
          minutes: "inWords",
          words: { en: "At least five days.", fr: "Au moins cinq jours." },
        },
      ],
      reaches: [{ count: { min: 300, of: "company" }, is: { hasCse: true } }],
      starts: [NOT_READ],
      who: {
        en: "People elected again who sit on its health and safety commission (CSSCT), from 300 employees",
        fr: "Les élus dont le mandat est renouvelé et qui siègent à la CSSCT, dès 300 salariés",
      },
    },
  ],
  id: "fr-staff-representatives",
  languages: ["fr"],
  name: { en: "Members of the CSE", fr: "Membres du CSE" },
  online: [NOT_READ],
  places: [{ country: "FR" }],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        from: [{ article: "R2315-15", text: FRANCE_COMMITTEE_PROOF.id }],
        kind: "says",
        words: {
          en: "The school’s attendance certificate, which the person hands you when they’re back.",
          fr: "L’attestation d’assiduité de l’organisme, que la personne vous remet à son retour.",
        },
      },
    ],
  },
  subject: "staffRepresentatives",
  texts: [
    FRANCE_COMMITTEE,
    FRANCE_COMMITTEE_WHEN,
    FRANCE_COMMITTEE_AGAIN,
    FRANCE_COMMITTEE_WHO,
    FRANCE_COMMITTEE_PROOF,
  ],
  who: {
    from: [committee("L2315-18")],
    words: {
      en: "Every company in France with a CSE, the elected staff committee.",
      fr: "Toute entreprise qui a un CSE.",
    },
  },
});
