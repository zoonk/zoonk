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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: [{ article: "anexo I, tabela 2", text: NR_20.id }],
          kind: "says",
          months: 36,
          words: {
            en: "Before starting, and every 1 to 3 years, by the course.",
            pt: "Antes de começar, e a cada 1 a 3 anos, dependendo do curso.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "20.3 e 20.4.1, tabela 1", text: NR_20.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "20.3 e 20.4.1, tabela 1", text: NR_20.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [
        { from: [{ article: "anexo I, tabela 1", text: NR_20.id }], kind: "says", minutes: 180 },
      ],
      reaches: [{ does: ["fuel"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever works where they’re kept", pt: "Quem trabalha onde eles ficam" },
    },
  ],
  id: "br-fuel",
  languages: ["pt"],
  name: { en: "Fuel and gas", pt: "Combustíveis e gás" },
  online: [{ kind: "notRead" }],
  places: [{ country: "BR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "fuel",
  texts: [NR_20],
  who: {
    from: [{ article: "20.3 e 20.4.1, tabela 1", text: NR_20.id }],
    words: {
      en: "Petrol stations, and places that keep more than 2 tons of flammable gas or 10,000 liters of fuel.",
      pt: "Postos de combustível, e lugares que guardam mais de 2 toneladas de gás inflamável ou 10 mil litros de combustível.",
    },
  },
});
