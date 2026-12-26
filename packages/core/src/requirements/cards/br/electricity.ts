import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NR_10, NR_10_NEXT } from "./new-texts";

export const brElectricity: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "10.8.8", text: NR_10.id }],
      id: "course",
      who: { en: "An authorized professional", pt: "Um profissional habilitado" },
      words: {
        en: "The dangers of electricity, protecting yourself, and first aid",
        pt: "Os riscos da eletricidade, como se proteger, e primeiros socorros",
      },
    },
  ],
  changes: [
    {
      from: [{ article: "Portaria MTE 737/2026, art. 5º", text: NR_10_NEXT.id }],
      inLessons: false,
      means: {
        en: "A new text of NR-10 replaces today’s, with other courses and hours.",
        pt: "Um novo texto da NR-10 substitui o de hoje, com outros cursos e cargas horárias.",
      },
      since: "2027-06-01",
      words: { en: "June 1, 2027: NR-10 changes", pt: "1º de junho de 2027: a NR-10 muda" },
    },
  ],
  id: "br-electricity",
  languages: ["pt"],
  name: { en: "Work with electricity", pt: "Trabalho com eletricidade" },

  places: [{ country: "BR" }],

  subject: "electricity",
  texts: [NR_10, NR_10_NEXT],

  when: {
    again: [{ from: [{ article: "10.8.8.2", text: NR_10.id }], months: 24 }],
    first: [{ countedFrom: "newRole", days: 0, from: [{ article: "10.8.8", text: NR_10.id }] }],
    words: {
      en: "Before starting, and every 2 years. Also when somebody changes jobs or is away for more than 3 months.",
      pt: "Antes de começar, e a cada 2 anos. Também quando alguém muda de função ou fica mais de 3 meses fora.",
    },
  },
  who: {
    conditions: [{ work: ["electricity"] }],
    from: [{ article: "10.1.2 e 10.8.8", text: NR_10.id }],
    people: {
      en: "Whoever works on electrical installations",
      pt: "Quem trabalha em instalações elétricas",
    },
    words: {
      en: "Every company where somebody installs, repairs or works close to electrical installations. Turning on a lamp or a machine doesn’t count.",
      pt: "Toda empresa onde alguém instala, conserta ou trabalha perto de instalações elétricas. Ligar uma lâmpada ou uma máquina não conta.",
    },
  },
});
