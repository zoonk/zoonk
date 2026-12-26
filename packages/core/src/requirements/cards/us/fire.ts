import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_EMERGENCY, OSHA_EXTINGUISHERS, OSHA_PREVENTION, OSHA_PROCESS } from "./texts/osha";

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
      from: [
        { article: "(b)(1)", text: OSHA_EXTINGUISHERS.id },
        { article: "(b)", text: OSHA_EMERGENCY.id },
        { article: "(b)", text: OSHA_PREVENTION.id },
      ],
      id: "write-plan",
      todo: {
        en: "Have an emergency plan and a fire prevention plan",
        es: "Tener un plan de emergencia y uno de prevención de incendios",
      },
      words: {
        en: "A plan for emergencies and one to prevent fires, in writing. With 10 people or fewer, you may just say them",
        es: "Un plan para emergencias y uno para prevenir incendios, por escrito. Con 10 personas o menos, basta decirlos",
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
      starts: [silent(OSHA_EXTINGUISHERS)],
      who: {
        en: "Everybody, about the extinguishers there are for them to use",
        es: "Todo el personal, sobre los extintores que hay para que los use",
      },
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
      ],
      holds: [NOT_READ],
      id: "everybody-leaves",
      isEveryone: true,
      lasts: [silent(OSHA_EMERGENCY)],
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
  texts: [OSHA_EXTINGUISHERS, OSHA_EMERGENCY, OSHA_PREVENTION, OSHA_PROCESS],
  who: {
    from: [
      { article: "(g)(1)", text: OSHA_EXTINGUISHERS.id },
      { article: "(b)(1)", text: OSHA_EXTINGUISHERS.id },
      { article: "(a)", text: OSHA_EMERGENCY.id },
      { article: "(a)(1)", text: OSHA_PROCESS.id },
      { article: "(n)", text: OSHA_PROCESS.id },
    ],
    line: [
      {
        words: {
          en: "Every company, with or without extinguishers",
          es: "Toda empresa, con o sin extintores",
        },
      },
    ],
    words: {
      en: "Every company. With extinguishers for your people to use, everybody learns about them. Without them, the rule wants a written policy that everybody leaves at the alarm, and people who know the plan. Plants with large amounts of dangerous chemicals have a rule of their own.",
      es: "Toda empresa. Con extintores para que los use tu personal, todos aprenden sobre ellos. Sin ellos, la norma pide una política por escrito de que todos salen al sonar la alarma, y gente que conozca el plan. Las plantas con grandes cantidades de químicos peligrosos tienen una regla propia.",
    },
  },
});
