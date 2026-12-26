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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [NR_23.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "23.3.2", text: NR_23.id }],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "notRead" }],
      reaches: [],
      starts: [{ kind: "notRead" }],
      who: { en: "Everybody", pt: "Todas as pessoas" },
    },
  ],
  id: "br-fire",
  languages: ["pt"],
  name: { en: "Fire: what everybody has to know", pt: "Incêndio: o que todo mundo precisa saber" },
  online: [{ kind: "notRead" }],
  places: [{ country: "BR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "fire",
  texts: [NR_23],
  who: {
    from: [{ article: "23.3.2", text: NR_23.id }],
    words: {
      en: "Every company with employees. Your state’s fire department can also ask for a trained brigade, and we haven’t read each state’s rules.",
      pt: "Toda empresa com empregados. O Corpo de Bombeiros do seu estado também pode pedir uma brigada treinada, e não lemos as regras de cada estado.",
    },
  },
});
