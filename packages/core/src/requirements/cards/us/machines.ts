import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_LOCKOUT } from "./texts/osha";

const source = (article: string) => ({ article, text: OSHA_LOCKOUT.id });

export const usMachines: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("(c)(7)(i)(A)")],
      id: "repairs",
      who: { en: "Somebody who knows your machines", es: "Alguien que conoce tus máquinas" },
      words: {
        en: "For whoever repairs or cleans one: cutting its power and locking it off first",
        es: "Para quien repara o limpia una: cortar la energía y bloquearla antes",
      },
    },
    {
      by: "lesson",
      from: [source("(c)(7)(i)(B) and (C)")],
      id: "others",
      words: {
        en: "For everybody else near them: never starting a machine that’s locked off",
        es: "Para quien trabaja cerca: nunca encender una máquina bloqueada",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [source("(c)(4) and (c)(6)")],
      id: "steps",
      todo: { en: "Check your steps for each machine", es: "Revisar tus pasos de cada máquina" },
      words: {
        en: "Written steps to lock off each machine, checked every year",
        es: "Los pasos por escrito para bloquear cada máquina, revisados cada año",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [{ kind: "notRead" }],
      from: [source("(c)(7)(i)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["machines"] }],
      starts: [
        {
          from: [source("(c)(7)(iii)")],
          kind: "says",
          words: {
            en: "The job, the machine or the steps change",
            es: "Cambia el puesto, la máquina o los pasos",
          },
        },
      ],
      who: {
        en: "Whoever repairs or cleans machines, and whoever runs them",
        es: "Quien repara o limpia máquinas, y quien las opera",
      },
    },
  ],
  id: "us-machines",
  languages: ["es"],
  name: { en: "Repairing machines safely", es: "Reparar máquinas sin riesgo" },
  online: [{ kind: "notRead" }],
  places: [{ country: "US" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: ["date", "personName"],
        from: [source("(c)(7)(iv)")],
        kind: "says",
        words: {
          en: "Each person’s name and the days of their training.",
          es: "El nombre de cada persona y los días de su capacitación.",
        },
      },
    ],
  },
  subject: "machines",
  texts: [OSHA_LOCKOUT],
  who: {
    from: [source("(c)(7)(i)")],
    words: {
      en: "Every company where somebody repairs or cleans a machine that could start by itself. Pulling a plug that stays in your hand is enough for a small one.",
      es: "Toda empresa donde alguien repara o limpia una máquina que podría encenderse sola. Para una pequeña basta desenchufarla y tener el enchufe en la mano.",
    },
  },
});
