import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_EMERGENCY, OSHA_EXTINGUISHERS } from "./texts/osha";

const source = (article: string) => ({ article, text: OSHA_EXTINGUISHERS.id });
const plan = (article: string) => ({ article, text: OSHA_EMERGENCY.id });

export const usFire: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(g)(1)")],
      id: "extinguishers",
      words: {
        en: "How an extinguisher works, and the danger of fighting a small fire",
        es: "Cómo funciona un extintor, y el peligro de apagar un fuego pequeño",
      },
    },
    {
      by: "person",
      from: [source("(g)(3)")],
      id: "chosen",
      who: { en: "Somebody who knows your equipment", es: "Alguien que conoce tu equipo" },
      words: {
        en: "Using the equipment, for the people your emergency plan picked for it",
        es: "Usar el equipo, para la gente que tu plan de emergencia eligió",
      },
    },
    {
      by: "company",
      from: [plan("(a), (e) and (f)")],
      id: "plan",
      todo: {
        en: "Go over your emergency plan with each person",
        es: "Repasar tu plan de emergencia con cada persona",
      },
      words: {
        en: "When a safety rule asks you for an emergency plan: going over it with each person, and training who helps others out",
        es: "Cuando una norma te pide un plan de emergencia: repasarlo con cada persona, y capacitar a quien ayuda a salir",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(g)(2) and (g)(4)")], kind: "says", months: 12 }],
      first: [
        { countedFrom: "firstDay", from: [source("(g)(2)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("(g)(1)")],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [{ is: { hasExtinguishers: true } }],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody", es: "Todo el personal" },
    },
  ],
  id: "us-fire",
  languages: ["es"],
  name: { en: "Fire extinguishers", es: "Extintores" },
  online: [{ kind: "notRead" }],
  places: [{ country: "US" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "fire",
  texts: [OSHA_EXTINGUISHERS, OSHA_EMERGENCY],
  who: {
    from: [source("(g)(1)")],
    words: {
      en: "Every company with extinguishers for its people to use. Where the plan is that everybody leaves and nobody fights a fire, other rules apply.",
      es: "Toda empresa con extintores para que los use su personal. Donde el plan es que todos salgan y nadie apague el fuego, se aplican otras reglas.",
    },
  },
});
