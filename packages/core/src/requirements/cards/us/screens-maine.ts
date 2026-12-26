import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { MAINE } from "./places";
import { ME_SCREENS, ME_SCREEN_WORDS } from "./texts/east";

export const usScreensMaine: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "(1)(B) and (C)", text: ME_SCREENS.id }],
      id: "course",
      words: {
        en: "Using the screen well, sitting well, and adjusting the desk and the chair",
        es: "Usar bien la pantalla, sentarse bien y ajustar el escritorio y la silla",
      },
    },
    {
      by: "person",
      from: [{ article: "(1)", text: ME_SCREENS.id }],
      id: "aloud",
      when: { en: "From 5 screens in one place", es: "Desde 5 pantallas en un lugar" },
      who: { en: "Somebody at the company", es: "Alguien de la empresa" },
      words: {
        en: "Somebody explaining it aloud, unless you have fewer than 5 screens in one place",
        es: "Alguien que lo explique de viva voz, salvo que tengas menos de 5 pantallas en un lugar",
      },
    },
    {
      by: "company",
      from: [{ article: "(1)(A)", text: ME_SCREENS.id }],
      id: "poster",
      todo: { en: "Post the law where people work", es: "Colgar la ley donde la gente trabaja" },
      words: {
        en: "A copy of the law on the wall, with a note in plain words",
        es: "Una copia de la ley en la pared, con una nota en palabras sencillas",
      },
    },
  ],
  asksMore: silent(ME_SCREENS),
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        { from: [{ article: "(3), every year", text: ME_SCREENS.id }], kind: "says", months: 12 },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "(3)", text: ME_SCREENS.id }],
          kind: "says",
          limits: [{ months: 1 }],
        },
      ],
      from: [{ article: "(5)", text: ME_SCREEN_WORDS.id }],
      holds: [NOT_READ],
      id: "operators",
      lasts: [silent(ME_SCREENS)],
      starts: [silent(ME_SCREENS)],
      who: {
        en: "Whoever works on a screen for more than 4 hours in a row, every day",
        es: "Quien trabaja frente a una pantalla más de 4 horas seguidas, cada día",
      },
    },
  ],
  id: "us-screens-maine",
  languages: ["es"],
  name: { en: "Working on a screen, Maine", es: "Trabajar frente a una pantalla, Maine" },
  online: [
    {
      from: [{ article: "(1)", text: ME_SCREENS.id }],
      kind: "says",
      words: {
        en: "In part. It’s given both in writing and aloud, unless you have fewer than 5 screens in one place.",
        es: "En parte. Se da por escrito y de viva voz, salvo que tengas menos de 5 pantallas en un lugar.",
      },
    },
  ],
  places: [MAINE],
  proof: {
    keepFor: [silent(ME_SCREENS, ME_SCREEN_WORDS)],
    keeps: [silent(ME_SCREENS, ME_SCREEN_WORDS)],
  },
  subject: "deskWork",
  texts: [ME_SCREENS, ME_SCREEN_WORDS],
  who: {
    from: [
      { article: "(4)", text: ME_SCREEN_WORDS.id },
      { article: "(5)", text: ME_SCREEN_WORDS.id },
    ],
    line: [
      {
        words: {
          en: "From 2 screens in one place, whoever is on one for more than 4 hours in a row",
          es: "Desde 2 pantallas en un lugar, quien pasa más de 4 horas seguidas en una",
        },
      },
    ],
    words: {
      en: "Companies in Maine with 2 screens or more in one place, where somebody’s main task is on one for more than 4 hours in a row, every day. Breaks don’t count.",
      es: "Empresas de Maine con 2 pantallas o más en un lugar, donde la tarea principal de alguien es frente a una por más de 4 horas seguidas, cada día. Los descansos no cuentan.",
    },
  },
  work: ["screens"],
});
