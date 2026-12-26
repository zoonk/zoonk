import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { FUEL_GROUPS } from "./fuel-groups";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_OTHERS_PROOF,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
} from "./nr-training";
import { NR_20 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_20.id });

const TEACHER = {
  en: "An instructor who can show they know the subject",
  pt: "Instrutor com proficiência no assunto",
};

export const brFuel: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("20.12.2 e 20.12.3.1"), source("20.12.10"), source("20.12.11 e 20.12.12")],
      id: "course",
      who: TEACHER,
      words: {
        en: "What catches fire, staying safe, emergencies, and practice with the fire equipment there",
        pt: "O que pega fogo, como se proteger, emergências, e prática nos equipamentos contra incêndio do local",
      },
    },
    {
      by: "person",
      for: { groups: ["benzene"] },
      from: [source("anexo IV, 5.1.1"), source("anexo IV, 4.1")],
      id: "benzene",
      who: TEACHER,
      words: {
        en: "How benzene gets into the body, signs of poisoning and avoiding it. The CIPA’s training covers it too",
        pt: "Como o benzeno entra no corpo, os sinais de intoxicação e como evitar. O treinamento da CIPA também fala disso",
      },
    },
    {
      by: "lesson",
      from: [source("20.12.4")],
      id: "others",
      words: {
        en: "For whoever never goes in: the risks and what to do in an emergency",
        pt: "Para quem não entra na área: os riscos e o que fazer numa emergência",
      },
    },
    {
      by: "company",
      from: [source("20.12.1"), source("20.12.14")],
      id: "paid",
      todo: {
        en: "Give it in working hours, with material",
        pt: "Dar no horário de trabalho, com material",
      },
      words: {
        en: "Paid by you, in working hours, with material for each person",
        pt: "Pago pela empresa, no horário de trabalho e com material para cada pessoa",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("20.12.13")],
      mark: null,
      words: { en: "A test they have to pass", pt: "Uma avaliação em que a pessoa precisa passar" },
    },
  ],
  cost: NR_COST,
  groups: FUEL_GROUPS,

  id: "br-fuel",
  languages: ["pt"],
  name: { en: "NR-20: Fuel and gas", pt: "NR-20: Combustíveis e gás" },
  needs: [NR_TECHNICAL_LEAD],
  online: [
    {
      from: [source("20.12.2 e 20.12.3.1"), { article: "1.7.9.1", text: NR_1.id }],
      kind: "says",
      words: {
        en: "Only the theory, and the course for whoever just goes in.",
        pt: "Só a teoria, e o curso de quem apenas entra na área.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: NR_OTHERS_PROOF,
  schedules: [
    {
      from: [source("20.4.1, tabela 1")],
      id: "class-1",
      words: {
        en: "Class I: a gas station, or up to 60 tons of gas and 5,000 m³ of fuel",
        pt: "Classe I: posto, ou até 60 toneladas de gás e 5.000 m³ de combustível",
      },
    },
    {
      from: [source("20.4.1, tabela 1"), source("anexo I, tabela 1")],
      id: "larger",
      words: { en: "Class II or III", pt: "Classe II ou III" },
    },
  ],
  subject: "fuel",
  texts: [NR_20, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [
      source("20.4.1, tabela 1"),
      source("anexo II, 1 e 1.1"),
      source("anexo II, 2 e 2.1"),
      source("anexo I, tabela 1"),
    ],
    line: [
      {
        words: {
          en: "Gas stations, and places with more than 1 ton of gas or 1 m³ of fuel",
          pt: "Postos, e locais com mais de 1 tonelada de gás ou 1 m³ de combustível",
        },
      },
    ],
    words: {
      en: "Gas stations, and places that bottle or pipe gas or keep more than 1 ton of flammable gas or 1 m³ (1,000 liters) of fuel. Shops of closed containers and larger sites (classes II and III) have tables of their own.",
      pt: "Postos, quem engarrafa gás ou distribui por tubulação, e lugares com mais de 1 tonelada de gás inflamável ou 1 m³ (mil litros) de combustível. Loja que só vende recipiente fechado e instalações maiores (classes II e III) têm tabelas próprias.",
    },
  },
  work: ["fuel"],
});
