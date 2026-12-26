import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_EQUIPMENT, OSHA_NOISE, OSHA_RESPIRATORS } from "./texts/osha";

const source = (article: string) => ({ article, text: OSHA_EQUIPMENT.id });
const masks = (article: string) => ({ article, text: OSHA_RESPIRATORS.id });
const noise = (article: string) => ({ article, text: OSHA_NOISE.id });

export const usProtectiveEquipment: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(f)(1)")],
      id: "course",
      words: {
        en: "When to wear it, which one, how to put it on and take it off, what it can’t do and how to look after it",
        es: "Cuándo usarlo, cuál, cómo ponérselo y quitárselo, qué no puede hacer y cómo cuidarlo",
      },
    },
    {
      by: "person",
      from: [source("(f)(2)")],
      id: "show",
      who: { en: "Somebody who knows the equipment", es: "Alguien que conoce el equipo" },
      words: {
        en: "Showing that you can use it, before the first job with it",
        es: "Mostrar que sabes usarlo, antes del primer trabajo con él",
      },
    },
    {
      by: "person",
      from: [masks("(k)"), noise("(k)")],
      id: "every-year",
      who: { en: "Somebody who knows the equipment", es: "Alguien que conoce el equipo" },
      words: {
        en: "Respirators, and work in loud noise: again every year",
        es: "Respiradores, y trabajo con mucho ruido: otra vez cada año",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [
        { countedFrom: "newRole", from: [source("(f)(2)")], kind: "says", limits: [{ days: 0 }] },
      ],
      from: [source("(f)(1)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["protectiveEquipment"] }],
      starts: [
        {
          from: [source("(f)(3)")],
          kind: "says",
          words: {
            en: "The work or the equipment changes, or somebody wears it wrong",
            es: "Cambia el trabajo o el equipo, o alguien lo usa mal",
          },
        },
      ],
      who: { en: "Whoever has to wear it", es: "Quien tiene que usarlo" },
    },
  ],
  id: "us-protective-equipment",
  languages: ["es"],
  name: { en: "Protective equipment", es: "Equipo de protección" },
  online: [
    {
      from: [source("(f)(2)")],
      kind: "says",
      words: {
        en: "In part. Each person has to show they can use it.",
        es: "En parte. Cada persona tiene que mostrar que sabe usarlo.",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "protectiveEquipment",
  texts: [OSHA_EQUIPMENT, OSHA_RESPIRATORS, OSHA_NOISE],
  who: {
    from: [source("(f)(1)")],
    words: {
      en: "Every company where the work calls for gloves, goggles, a helmet, a mask or other protection.",
      es: "Toda empresa donde el trabajo pide guantes, lentes, casco, mascarilla u otra protección.",
    },
  },
});
