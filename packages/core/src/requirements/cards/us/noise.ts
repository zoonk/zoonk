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
          words: {
            en: "Each time, about the protection and the way of working you have then.",
            es: "Cada vez, sobre la protección y la forma de trabajar que tengas entonces.",
          },
        },
      ],
      first: [silent(OSHA_NOISE)],
      from: [{ article: "(k)(1)", text: OSHA_NOISE.id }],
      holds: [NOT_READ],
      id: "exposed",
      lasts: [silent(OSHA_NOISE)],
      reaches: [{ does: ["loudNoise"] }],
      starts: [silent(OSHA_NOISE)],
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
      en: "Every company where somebody works in 85 decibels or more, on average over 8 hours. Only measuring it tells you. Having to raise your voice to somebody beside you is a sign that it may be. Building sites have a rule of their own.",
      es: "Toda empresa donde alguien trabaja con 85 decibeles o más, en promedio de 8 horas. Solo se sabe midiendo. Tener que alzar la voz para hablar con quien está al lado es una señal de que puede ser así. Las obras tienen su propia regla.",
    },
  },
});
