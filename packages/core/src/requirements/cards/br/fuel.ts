import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NR_20 } from "./new-texts";

export const brFuel: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "20.12 e anexo I", text: NR_20.id }],
      id: "course",
      who: {
        en: "Somebody who knows the subject and the workplace",
        pt: "Alguém que conhece o assunto e o lugar de trabalho",
      },
      words: {
        en: "What catches fire, how to stay safe and what to do in an emergency, with a part on the job",
        pt: "O que pega fogo, como se proteger e o que fazer numa emergência, com uma parte prática",
      },
    },
  ],

  id: "br-fuel",
  languages: ["pt"],
  name: { en: "Fuel and gas", pt: "Combustíveis e gás" },

  places: [{ country: "BR" }],

  subject: "fuel",
  texts: [NR_20],
  time: {
    minimum: [{ from: [{ article: "anexo I, tabela 1", text: NR_20.id }], minutes: 180 }],
    words: {
      en: "3 to 32 hours, by the job and by how much is kept there.",
      pt: "De 3 a 32 horas, dependendo da função e da quantidade guardada.",
    },
  },
  when: {
    again: [{ from: [{ article: "anexo I, tabela 2", text: NR_20.id }], months: 36 }],
    words: {
      en: "Before starting, and every 1 to 3 years, by the course.",
      pt: "Antes de começar, e a cada 1 a 3 anos, dependendo do curso.",
    },
  },
  who: {
    conditions: [{ work: ["fuel"] }],
    from: [{ article: "20.3 e 20.4.1, tabela 1", text: NR_20.id }],
    people: { en: "Whoever works where they’re kept", pt: "Quem trabalha onde eles ficam" },
    words: {
      en: "Petrol stations, and places that keep more than 2 tons of flammable gas or 10,000 liters of fuel.",
      pt: "Postos de combustível, e lugares que guardam mais de 2 toneladas de gás inflamável ou 10 mil litros de combustível.",
    },
  },
});
