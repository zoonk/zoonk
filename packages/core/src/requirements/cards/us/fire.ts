import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_EMERGENCY, OSHA_EXTINGUISHERS, OSHA_PROCESS } from "./texts/osha";

/** Without extinguishers for people to use, or beside enough of a dangerous chemical, whatever else is there. */
const WITH_PLAN: LawWithoutCourse["groups"][number]["reaches"] = [
  { is: { hasExtinguishers: false } },
  { does: ["tonsOfChemicals"] },
];

export const usFire: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: { groups: ["everybody"] },
      from: [{ article: "(g)(1)", text: OSHA_EXTINGUISHERS.id }],
      id: "extinguishers",
      words: {
        en: "How an extinguisher works, and the danger of fighting a small fire",
        es: "Cómo funciona un extintor, y el peligro de apagar un fuego pequeño",
      },
    },
    {
      by: "person",
      for: { groups: ["fire-fighters"] },
      from: [{ article: "(g)(3)", text: OSHA_EXTINGUISHERS.id }],
      id: "chosen",
      who: { en: "Somebody who knows your equipment", es: "Alguien que conoce tu equipo" },
      words: {
        en: "Using the equipment, for the people your emergency plan picked for it",
        es: "Usar el equipo, para la gente que tu plan de emergencia eligió",
      },
    },
    {
      by: "person",
      for: { groups: ["everybody-leaves"] },
      from: [{ article: "(f)", text: OSHA_EMERGENCY.id }],
      id: "plan",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "Your emergency plan, gone over with each person",
        es: "Tu plan de emergencia, repasado con cada persona",
      },
    },
    {
      by: "person",
      for: { groups: ["helpers"] },
      from: [{ article: "(e)", text: OSHA_EMERGENCY.id }],
      id: "helpers",
      who: { en: "Somebody who knows your plan", es: "Alguien que conoce tu plan" },
      words: {
        en: "Helping others out in an emergency, for the people you pick",
        es: "Ayudar a los demás a salir en una emergencia, para la gente que elijas",
      },
    },
    {
      by: "company",
      for: { groups: ["everybody-leaves"] },
      from: [{ article: "(b)", text: OSHA_EMERGENCY.id }],
      id: "write-plan",
      todo: { en: "Write your emergency plan", es: "Escribir tu plan de emergencia" },
      words: {
        en: "A written emergency plan where people can read it. With 10 people or fewer, you may just say it",
        es: "Un plan de emergencia por escrito donde la gente pueda leerlo. Con 10 personas o menos, basta decirlo",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        { from: [{ article: "(g)(2)", text: OSHA_EXTINGUISHERS.id }], kind: "says", months: 12 },
      ],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(g)(2)", text: OSHA_EXTINGUISHERS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(g)(1)", text: OSHA_EXTINGUISHERS.id }],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(OSHA_EXTINGUISHERS)],
      reaches: [{ is: { hasExtinguishers: true } }],
      starts: [silent(OSHA_EXTINGUISHERS)],
      who: { en: "Everybody", es: "Todo el personal" },
    },
    {
      again: [
        { from: [{ article: "(g)(4)", text: OSHA_EXTINGUISHERS.id }], kind: "says", months: 12 },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(g)(4)", text: OSHA_EXTINGUISHERS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(g)(3)", text: OSHA_EXTINGUISHERS.id }],
      holds: [NOT_READ],
      id: "fire-fighters",
      lasts: [silent(OSHA_EXTINGUISHERS)],
      reaches: [{ is: { hasExtinguishers: true } }],
      starts: [silent(OSHA_EXTINGUISHERS)],
      who: {
        en: "Whoever your plan picks to fight a fire",
        es: "Quien tu plan elige para apagar un fuego",
      },
    },
    {
      again: [silent(OSHA_EMERGENCY)],
      first: [
        {
          countedFrom: "firstDay",
          from: [{ article: "(f)", text: OSHA_EMERGENCY.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [
        { article: "(b)(1)", text: OSHA_EXTINGUISHERS.id },
        { article: "(f)", text: OSHA_EMERGENCY.id },
        { article: "(n)", text: OSHA_PROCESS.id },
      ],
      holds: [NOT_READ],
      id: "everybody-leaves",
      isEveryone: true,
      lasts: [silent(OSHA_EMERGENCY)],
      reaches: WITH_PLAN,
      starts: [
        {
          from: [{ article: "(f)", text: OSHA_EMERGENCY.id }],
          kind: "says",
          words: {
            en: "The plan changes, or what somebody does in it",
            es: "Cambia el plan, o lo que alguien hace en él",
          },
        },
      ],
      who: {
        en: "Everybody, about your emergency plan",
        es: "Todo el personal, sobre tu plan de emergencia",
      },
    },
    {
      again: [silent(OSHA_EMERGENCY)],
      first: [silent(OSHA_EMERGENCY)],
      from: [{ article: "(e)", text: OSHA_EMERGENCY.id }],
      holds: [NOT_READ],
      id: "helpers",
      lasts: [silent(OSHA_EMERGENCY)],
      reaches: WITH_PLAN,
      starts: [silent(OSHA_EMERGENCY)],
      who: { en: "Whoever helps others out", es: "Quien ayuda a los demás a salir" },
    },
  ],
  id: "us-fire",
  languages: ["es"],
  name: { en: "Fire and emergencies", es: "Incendios y emergencias" },
  online: [silent(OSHA_EXTINGUISHERS, OSHA_EMERGENCY)],
  places: [{ country: "US" }],
  proof: {
    keepFor: [silent(OSHA_EXTINGUISHERS, OSHA_EMERGENCY)],
    keeps: [silent(OSHA_EXTINGUISHERS, OSHA_EMERGENCY)],
  },
  subject: "fire",
  texts: [OSHA_EXTINGUISHERS, OSHA_EMERGENCY, OSHA_PROCESS],
  who: {
    from: [
      { article: "(g)(1)", text: OSHA_EXTINGUISHERS.id },
      { article: "(b)(1)", text: OSHA_EXTINGUISHERS.id },
      { article: "(a)", text: OSHA_EMERGENCY.id },
      { article: "(a)(1)", text: OSHA_PROCESS.id },
      { article: "(n)", text: OSHA_PROCESS.id },
    ],
    words: {
      en: "Every company. With extinguishers for your people to use, everybody learns about them. Without them, or beside tons of dangerous chemicals, the rules want a plan that gets everybody out, and people who know it. Other federal rules may ask for that plan too, and we haven’t read them all.",
      es: "Toda empresa. Con extintores para que los use tu personal, todos aprenden sobre ellos. Sin ellos, o junto a toneladas de químicos peligrosos, las normas piden un plan para que todos salgan, y gente que lo conozca. Otras normas federales también pueden pedir ese plan, y no las leímos todas.",
    },
  },
});
