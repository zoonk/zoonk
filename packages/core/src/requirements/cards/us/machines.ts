import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_LOCKOUT } from "./texts/osha";

const STARTS: LawWithoutCourse["groups"][number]["starts"] = [
  {
    from: [{ article: "(c)(7)(iii)(A)", text: OSHA_LOCKOUT.id }],
    kind: "says",
    words: {
      en: "Somebody’s job changes, a machine brings a new danger, or the steps change",
      es: "Cambia el trabajo de alguien, una máquina trae un peligro nuevo, o cambian los pasos",
    },
  },
  {
    from: [{ article: "(c)(7)(iii)(B)", text: OSHA_LOCKOUT.id }],
    kind: "says",
    words: {
      en: "A check finds that somebody isn’t following the steps",
      es: "Una revisión encuentra que alguien no sigue los pasos",
    },
  },
];

export const usMachines: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      for: { groups: ["repairers"] },
      from: [{ article: "(c)(7)(i)(A)", text: OSHA_LOCKOUT.id }],
      id: "repairs",
      who: { en: "Somebody who knows your machines", es: "Alguien que conoce tus máquinas" },
      words: {
        en: "For whoever repairs or cleans one: cutting its power and locking it off first",
        es: "Para quien repara o limpia una: cortar la energía y bloquearla antes",
      },
    },
    {
      by: "lesson",
      from: [{ article: "(c)(7)(i)(B) and (C)", text: OSHA_LOCKOUT.id }],
      id: "others",
      words: {
        en: "For everybody else near them: never starting a machine that’s locked off",
        es: "Para quien trabaja cerca: nunca encender una máquina bloqueada",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      from: [
        { article: "(c)(4)(i)", text: OSHA_LOCKOUT.id },
        { article: "(c)(4)(i), the exception", text: OSHA_LOCKOUT.id },
        { article: "(c)(6)(i)", text: OSHA_LOCKOUT.id },
      ],
      id: "steps",
      todo: { en: "Check your steps for each machine", es: "Revisar tus pasos de cada máquina" },
      words: {
        en: "The steps to lock off each machine, in writing but for some simple ones, checked every year",
        es: "Los pasos para bloquear cada máquina, por escrito salvo en algunas sencillas, revisados cada año",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [{ article: "(c)(4)(i)", text: OSHA_LOCKOUT.id }],
      kind: "says",
      words: {
        en: "The steps to lock off each machine",
        es: "Los pasos para bloquear cada máquina",
      },
    },
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_LOCKOUT)],
      first: [silent(OSHA_LOCKOUT)],
      from: [{ article: "(c)(7)(i)(A)", text: OSHA_LOCKOUT.id }],
      holds: [NOT_READ],
      id: "repairers",
      lasts: [silent(OSHA_LOCKOUT)],
      starts: STARTS,
      who: { en: "Whoever repairs or cleans machines", es: "Quien repara o limpia máquinas" },
    },
    {
      again: [silent(OSHA_LOCKOUT)],
      first: [silent(OSHA_LOCKOUT)],
      from: [{ article: "(c)(7)(i)(B) and (C)", text: OSHA_LOCKOUT.id }],
      holds: [NOT_READ],
      id: "near-them",
      lasts: [silent(OSHA_LOCKOUT)],
      starts: STARTS,
      who: { en: "Whoever runs one, or works near it", es: "Quien opera una, o trabaja cerca" },
    },
  ],
  id: "us-machines",
  languages: ["es"],
  name: { en: "Repairing machines safely", es: "Reparar máquinas sin riesgo" },
  online: [silent(OSHA_LOCKOUT)],
  places: [{ country: "US" }],
  proof: {
    keepFor: [silent(OSHA_LOCKOUT)],
    keeps: [
      {
        fields: ["personName", "date"],
        from: [{ article: "(c)(7)(iv)", text: OSHA_LOCKOUT.id }],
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
    from: [
      { article: "(c)(7)(i)", text: OSHA_LOCKOUT.id },
      { article: "(a)(1)(ii)(A)", text: OSHA_LOCKOUT.id },
      { article: "(a)(2)(iii)(A)", text: OSHA_LOCKOUT.id },
    ],
    leavesOut: [
      {
        from: [{ article: "(a)(1)(ii)(A)", text: OSHA_LOCKOUT.id }],
        words: { en: "Farms and building sites", es: "Granjas y obras" },
      },
      {
        from: [{ article: "(a)(2)(iii)(A)", text: OSHA_LOCKOUT.id }],
        words: {
          en: "Whoever just unplugs the machine and keeps the plug with them",
          es: "Quien solo desenchufa la máquina y tiene el enchufe consigo",
        },
      },
    ],
    words: {
      en: "Every company where somebody repairs or cleans a machine that could start by itself.",
      es: "Toda empresa donde alguien repara o limpia una máquina que podría encenderse sola.",
    },
  },
  work: ["machines"],
});
