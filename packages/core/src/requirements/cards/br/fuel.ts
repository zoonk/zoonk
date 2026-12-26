import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { FUEL_GROUPS } from "./fuel-groups";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_PROOF,
} from "./nr-training";
import { NR_20 } from "./texts/work-places";
import { NR_1 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_20.id });

const TEACHER = {
  en: "An instructor who can show they know the subject. In the advanced courses, a licensed professional answers for it",
  pt: "Instrutor com proficiência no assunto. Nos cursos avançados, um profissional habilitado responde pelo treinamento",
};

export const brFuel: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("20.12.2 e 20.12.3.1"), source("20.12.10"), source("20.12.11 e 20.12.12")],
      id: "course",
      who: TEACHER,
      words: {
        en: "What catches fire, how to stay safe and what to do in an emergency, with practice on the fire equipment there",
        pt: "O que pega fogo, como se proteger e o que fazer numa emergência, com prática nos equipamentos contra incêndio do local",
      },
    },
    {
      by: "person",
      for: { groups: ["benzene"] },
      from: [source("anexo IV, 5.1.1"), source("anexo IV, 4.1")],
      id: "benzene",
      who: TEACHER,
      words: {
        en: "The dangers of benzene in gasoline: how it gets into the body, the signs of poisoning and how to avoid it. The CIPA’s training there covers it too",
        pt: "Os perigos do benzeno da gasolina: como entra no corpo, os sinais de intoxicação e como evitar. O treinamento da CIPA no posto também fala disso",
      },
    },
    {
      by: "lesson",
      from: [source("20.12.4")],
      id: "others",
      words: {
        en: "For whoever never goes into that area: the risks and what to do in an emergency",
        pt: "Para quem não entra nessa área: os riscos e o que fazer numa emergência",
      },
    },
    {
      by: "company",
      from: [source("20.12.1")],
      id: "paid",
      todo: { en: "Give the course in paid hours", pt: "Dar o curso no horário de trabalho" },
      words: {
        en: "The course paid by the company, in working hours",
        pt: "Curso pago pela empresa e no horário de trabalho",
      },
    },
    {
      by: "company",
      from: [source("20.12.14")],
      id: "handout",
      todo: { en: "Hand out the course material", pt: "Entregar o material do curso" },
      words: { en: "Course material for each person", pt: "Material do curso para cada pessoa" },
    },
    {
      by: "company",
      from: [source("20.12.15")],
      id: "who-has-what",
      keptAs: "record",
      todo: { en: "Know which course each person took", pt: "Saber qual curso cada pessoa fez" },
      words: {
        en: "A way to see which course each person took",
        pt: "Um jeito de ver qual curso cada pessoa fez",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [
    {
      from: [source("20.12.13")],
      mark: null,
      words: {
        en: "A test. Only whoever passes gets the certificate.",
        pt: "Uma avaliação. Só recebe o certificado quem é aprovado.",
      },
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
        en: "Only the theory, and the short course for whoever just goes in. Practice has to be in person.",
        pt: "Só a teoria, e o curso de iniciação de quem apenas entra na área. A prática tem que ser presencial.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: NR_TRAINING_PROOF,
  subject: "fuel",
  texts: [NR_20, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [
      source("20.4.1, tabela 1"),
      source("20.4.1.1"),
      source("anexo II, 1 e 1.1"),
      source("anexo II, 2 e 2.1"),
      source("anexo I, tabela 1, segurança"),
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
      en: "Gas stations, places that bottle or pipe gas, and places that keep more than 1 ton of flammable gas or 1 m³ (1,000 liters) of fuel. The class depends first on what a place does, then on how much it keeps. A shop that only sells closed containers of up to 20 liters follows a table of its own, and whoever looks after safety on a larger site has a course of their own.",
      pt: "Postos, quem engarrafa gás ou distribui por tubulação, e lugares que guardam mais de 1 tonelada de gás inflamável ou 1 m³ (mil litros) de combustível. A classe depende primeiro do que o lugar faz, e depois de quanto ele guarda. Loja que só vende recipiente fechado de até 20 litros segue uma tabela própria, e quem cuida da segurança do trabalho numa instalação maior tem um curso próprio.",
    },
  },
  work: ["fuel"],
});
