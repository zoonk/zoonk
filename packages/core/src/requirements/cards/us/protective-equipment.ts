import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { OSHA_EQUIPMENT, OSHA_RESPIRATORS } from "./texts/osha";

export const usProtectiveEquipment: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(f)(1)", text: OSHA_EQUIPMENT.id }],
      id: "course",
      words: {
        en: "When to wear it, which one, how to put it on and take it off, what it can’t do and how to look after it",
        es: "Cuándo usarlo, cuál, cómo ponérselo y quitárselo, qué no puede hacer y cómo cuidarlo",
      },
    },
    {
      by: "person",
      from: [{ article: "(f)(2)", text: OSHA_EQUIPMENT.id }],
      id: "show",
      who: { en: "Somebody who knows the equipment", es: "Alguien que conoce el equipo" },
      words: {
        en: "Showing that you can use it, before the first job with it",
        es: "Mostrar que sabes usarlo, antes del primer trabajo con él",
      },
    },
    {
      by: "person",
      for: { groups: ["respirators"] },
      from: [{ article: "(k)(1)", text: OSHA_RESPIRATORS.id }],
      id: "respirators",
      who: { en: "Somebody who knows the equipment", es: "Alguien que conoce el equipo" },
      words: {
        en: "Respirators: checking the fit and the seal, and what to do when one fails",
        es: "Respiradores: revisar el ajuste y el sello, y qué hacer cuando uno falla",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_EQUIPMENT)],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(f)(2)", text: OSHA_EQUIPMENT.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(f)(1)", text: OSHA_EQUIPMENT.id }],
      holds: [NOT_READ],
      id: "wearers",
      lasts: [silent(OSHA_EQUIPMENT)],
      reaches: [{ does: ["protectiveEquipment"] }],
      starts: [
        {
          from: [{ article: "(f)(3)(i) and (ii)", text: OSHA_EQUIPMENT.id }],
          kind: "says",
          words: {
            en: "A change makes what they learned out of date",
            es: "Un cambio deja atrás lo que aprendieron",
          },
        },
        {
          from: [{ article: "(f)(3)", text: OSHA_EQUIPMENT.id }],
          kind: "says",
          words: {
            en: "Somebody doesn’t know how to use it anymore",
            es: "Alguien ya no sabe usarlo",
          },
        },
      ],
      who: { en: "Whoever has to wear it", es: "Quien tiene que usarlo" },
    },
    {
      again: [
        { from: [{ article: "(k)(5)", text: OSHA_RESPIRATORS.id }], kind: "says", months: 12 },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(k)(3)", text: OSHA_RESPIRATORS.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "(k)", text: OSHA_RESPIRATORS.id }],
      holds: [NOT_READ],
      id: "respirators",
      lasts: [silent(OSHA_RESPIRATORS)],
      reaches: [{ does: ["respirators"] }],
      starts: [
        {
          from: [{ article: "(k)(5)", text: OSHA_RESPIRATORS.id }],
          kind: "says",
          words: {
            en: "A change makes what they learned out of date, or somebody doesn’t know how to use it anymore",
            es: "Un cambio deja atrás lo que aprendieron, o alguien ya no sabe usarlo",
          },
        },
      ],
      who: { en: "Whoever has to wear a respirator", es: "Quien tiene que usar un respirador" },
    },
  ],
  id: "us-protective-equipment",
  languages: ["es"],
  name: { en: "Protective equipment", es: "Equipo de protección" },
  online: [
    {
      from: [{ article: "(f)(2)", text: OSHA_EQUIPMENT.id }],
      kind: "says",
      words: {
        en: "In part. Each person has to show they can use it.",
        es: "En parte. Cada persona tiene que mostrar que sabe usarlo.",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [silent(OSHA_EQUIPMENT, OSHA_RESPIRATORS)],
    keeps: [silent(OSHA_EQUIPMENT, OSHA_RESPIRATORS)],
  },
  subject: "protectiveEquipment",
  texts: [OSHA_EQUIPMENT, OSHA_RESPIRATORS],
  who: {
    from: [{ article: "(f)(1)", text: OSHA_EQUIPMENT.id }],
    words: {
      en: "Every company where the work calls for gloves, goggles, a helmet, a respirator or other protection.",
      es: "Toda empresa donde el trabajo pide guantes, lentes, casco, respirador u otra protección.",
    },
  },
});
