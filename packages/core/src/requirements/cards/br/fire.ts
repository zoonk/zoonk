import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NR_23 } from "./lesson-texts";

export const brFire: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "23.3.2", text: NR_23.id }],
      id: "course",
      words: {
        en: "Using the extinguishers, knowing the alarm, and getting out safely",
        pt: "Usar os extintores, conhecer o alarme e sair com segurança",
      },
    },
  ],

  id: "br-fire",
  languages: ["pt"],
  name: { en: "Fire: what everybody has to know", pt: "Incêndio: o que todo mundo precisa saber" },

  places: [{ country: "BR" }],

  subject: "fire",
  texts: [NR_23],

  when: {
    words: { en: "The rule gives no interval.", pt: "A norma não diz de quanto em quanto tempo." },
  },
  who: {
    conditions: [],
    from: [{ article: "23.3.2", text: NR_23.id }],
    people: { en: "Everybody", pt: "Todas as pessoas" },
    words: {
      en: "Every company with employees. Your state’s fire department can also ask for a trained brigade, and we haven’t read each state’s rules.",
      pt: "Toda empresa com empregados. O Corpo de Bombeiros do seu estado também pode pedir uma brigada treinada, e não lemos as regras de cada estado.",
    },
  },
});
