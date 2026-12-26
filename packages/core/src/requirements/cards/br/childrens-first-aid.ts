import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { LEI_13722 } from "./new-texts";

export const brChildrensFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "art. 1º e 2º", text: LEI_13722.id }],
      id: "course",
      who: { en: "A qualified professional", pt: "Um profissional habilitado" },
      words: {
        en: "What to do in an accident until help comes",
        pt: "O que fazer num acidente até a ajuda chegar",
      },
    },
  ],

  id: "br-childrens-first-aid",
  languages: ["pt"],
  name: { en: "First aid in schools", pt: "Primeiros socorros em escolas" },

  places: [{ country: "BR" }],

  subject: "childrensFirstAid",
  texts: [LEI_13722],

  when: {
    again: [{ from: [{ article: "art. 1º, § 1º", text: LEI_13722.id }], months: 12 }],
    words: { en: "Every year.", pt: "Todo ano." },
  },
  who: {
    conditions: [{ work: ["children"] }],
    from: [{ article: "art. 1º", text: LEI_13722.id }],
    people: { en: "Part of the teachers and staff", pt: "Parte dos professores e funcionários" },
    words: {
      en: "Schools and places where children play. The law says the number of people depends on how many children and staff there are.",
      pt: "Escolas e espaços de recreação infantil. A lei diz que a quantidade de pessoas depende de quantas crianças e funcionários há.",
    },
  },
});
