import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CA_NOISE } from "./texts/california-work";
import { OSHA_NOISE } from "./texts/osha";

export const usNoise: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(k)(3)", text: OSHA_NOISE.id }],
      id: "course",
      words: {
        en: "What noise does to your hearing, how to choose and wear protection, and what the hearing test is for",
        es: "Qué le hace el ruido a tu oído, cómo elegir y usar protección, y para qué sirve la prueba de audición",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [
            { article: "(k)(2)", text: OSHA_NOISE.id },
            { article: "(a)(2)", text: CA_NOISE.id },
          ],
          kind: "says",
          months: 12,
        },
      ],
      first: [silent(OSHA_NOISE)],
      from: [{ article: "(k)(1)", text: OSHA_NOISE.id }],
      holds: [NOT_READ],
      id: "exposed",
      lasts: [silent(OSHA_NOISE)],
      reaches: [{ does: ["loudNoise"] }],
      starts: [
        {
          from: [{ article: "(k)(2)", text: OSHA_NOISE.id }],
          kind: "says",
          words: {
            en: "The protection or the way of working changes",
            es: "Cambia la protección o la forma de trabajar",
          },
        },
      ],
      who: { en: "Whoever works in loud noise", es: "Quien trabaja con ruido fuerte" },
    },
  ],
  id: "us-noise",
  languages: ["es"],
  name: { en: "Loud noise at work", es: "Ruido fuerte en el trabajo" },
  online: [silent(OSHA_NOISE)],
  places: [{ country: "US" }],
  proof: { keepFor: [silent(OSHA_NOISE)], keeps: [silent(OSHA_NOISE)] },
  subject: "noise",
  texts: [OSHA_NOISE, CA_NOISE],
  who: {
    from: [
      { article: "(k)(1)", text: OSHA_NOISE.id },
      { article: "(a)(1)", text: CA_NOISE.id },
    ],
    words: {
      en: "Every company where somebody works in 85 decibels or more, on average over 8 hours. That’s about as loud as a place where you have to raise your voice to somebody beside you. Building sites have a rule of their own.",
      es: "Toda empresa donde alguien trabaja con 85 decibeles o más, en promedio de 8 horas. Es más o menos un lugar donde hay que alzar la voz para hablar con quien está al lado. Las obras tienen su propia regla.",
    },
  },
});
