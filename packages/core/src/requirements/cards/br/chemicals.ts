import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NR_26 } from "./new-texts";

export const brChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "26.5.2, a", text: NR_26.id }],
      id: "labels",
      words: {
        en: "Reading the label and the safety data sheet",
        pt: "Ler o rótulo e a ficha com dados de segurança",
      },
    },
    {
      by: "lesson",
      from: [{ article: "26.5.2, b", text: NR_26.id }],
      id: "dangers",
      words: {
        en: "What’s dangerous, how to use it safely and what to do in an emergency",
        pt: "O que é perigoso, como usar com segurança e o que fazer numa emergência",
      },
    },
    {
      by: "company",
      from: [{ article: "26.5.1", text: NR_26.id }],
      id: "sheets",
      todo: { en: "Leave the data sheets within reach", pt: "Deixar as fichas de segurança à mão" },
      words: {
        en: "The data sheet of each product, where people can read it",
        pt: "A ficha de segurança de cada produto, onde as pessoas possam ler",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [NR_26.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "26.5.2", text: NR_26.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["chemicals", "cleansBuildings"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever uses chemicals", pt: "Quem usa produtos químicos" },
    },
  ],
  id: "br-chemicals",
  languages: ["pt"],
  name: { en: "Chemicals at work", pt: "Produtos químicos no trabalho" },
  online: [{ kind: "notRead" }],
  places: [{ country: "BR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "chemicals",
  texts: [NR_26],
  who: {
    from: [{ article: "26.5.2", text: NR_26.id }],
    words: {
      en: "Every company where somebody uses dangerous chemicals. Strong cleaners, paint, glue and hair products can be among them: the label says so.",
      pt: "Toda empresa onde alguém usa produtos perigosos. Produtos de limpeza fortes, tinta, cola e produtos de cabelo podem ser: o rótulo diz.",
    },
  },
});
