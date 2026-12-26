import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { MAINE } from "./places";
import { ME_SCREENS, ME_SCREEN_WORDS } from "./texts/east";

const source = (article: string) => ({ article, text: ME_SCREENS.id });

export const usScreensMaine: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [source("(1)(B) and (C)")],
      id: "course",
      words: {
        en: "Setting up the screen, sitting well, and avoiding pain and tired eyes",
        es: "Acomodar la pantalla, sentarse bien, y evitar el dolor y la vista cansada",
      },
    },
    {
      by: "person",
      from: [source("(1)")],
      id: "aloud",
      who: { en: "Somebody from your company", es: "Alguien de tu empresa" },
      words: {
        en: "Also said aloud, unless you have fewer than 5 screens in one place",
        es: "También en voz alta, salvo si tienes menos de 5 pantallas en un lugar",
      },
    },
    {
      by: "company",
      from: [source("(1)(A)")],
      id: "poster",
      todo: { en: "Hang the law and what it means", es: "Colgar la ley y lo que significa" },
      words: {
        en: "The law itself on the wall, with a note in plain words",
        es: "La ley en la pared, con una nota en palabras sencillas",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(3)")], kind: "says", months: 12 }],
      first: [
        { countedFrom: "newRole", from: [source("(3)")], kind: "says", limits: [{ days: 30 }] },
      ],
      from: [{ article: "(4) to (6)", text: ME_SCREEN_WORDS.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["office", "callCenter"] }],
      starts: [{ kind: "notRead" }],
      who: {
        en: "Whoever works on a screen for more than 4 hours in a row, every day",
        es: "Quien trabaja frente a una pantalla más de 4 horas seguidas, todos los días",
      },
    },
  ],
  id: "us-screens-maine",
  languages: ["es"],
  name: { en: "Working on a screen, Maine", es: "Trabajar frente a una pantalla, Maine" },
  online: [
    {
      from: [source("(1)")],
      kind: "says",
      words: {
        en: "In part. It’s given both in writing and aloud, unless you have fewer than 5 screens in one place.",
        es: "En parte. Se da por escrito y en voz alta, salvo si tienes menos de 5 pantallas en un lugar.",
      },
    },
  ],
  places: [MAINE],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "deskWork",
  texts: [ME_SCREENS, ME_SCREEN_WORDS],
  who: {
    from: [{ article: "(4) to (6)", text: ME_SCREEN_WORDS.id }],
    words: {
      en: "Companies in Maine with 2 screens or more in one place. Cash registers don’t count.",
      es: "Empresas de Maine con 2 pantallas o más en un mismo lugar. Las cajas registradoras no cuentan.",
    },
  },
});
