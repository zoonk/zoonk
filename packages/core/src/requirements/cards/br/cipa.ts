import { type LawGroup, type Requirement } from "../../requirement-contract";
import {
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_PROOF,
  NR_TRAINING_STARTS,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_5 } from "./texts";

const HOUR = 60;
const MOST_HOURS_A_DAY = 8;
const REUSED_FOR_MONTHS = 24;

const source = (article: string) => ({ article, text: NR_5.id });
const general = (article: string) => ({ article, text: NR_1.id });

const HOURS_BY_RISK_GRADE = [
  { article: "5.7.4, a", grade: 1, hours: 8 },
  { article: "5.7.4, b", grade: 2, hours: 12 },
  { article: "5.7.4, c", grade: 3, hours: 16 },
  { article: "5.7.4, d", grade: 4, hours: 20 },
];

const shared = {
  again: [
    {
      from: [source("5.7.1 e 5.7.3")],
      kind: "says",
      months: REUSED_FOR_MONTHS,
      words: {
        en: "Before taking the seat, or within 30 days of taking it when it’s the workplace’s first CIPA. A training less than 2 years old, from the same company, can be reused.",
        pt: "Antes da posse, ou em até 30 dias depois dela quando é a primeira CIPA do local. Um treinamento de menos de 2 anos, na mesma empresa, pode ser aproveitado.",
      },
    },
  ],
  first: [
    {
      countedFrom: "newRole",
      for: { groups: ["members"], is: { isFirstCipa: true } },
      from: [source("5.7.1.1")],
      kind: "says",
      limits: [{ days: 30 }],
    },
    { countedFrom: "newRole", from: [source("5.7.1")], kind: "says", limits: [{ days: 0 }] },
  ],
  from: [
    source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
    source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
  ],
  holds: [{ kind: "notRead" }],
  lasts: [
    ...HOURS_BY_RISK_GRADE.map(({ article, grade, hours }) => ({
      for: { riskGrade: { max: grade, min: grade } },
      from: [source(article), source("5.7.4.1")],
      kind: "says" as const,
      minutes: hours * HOUR,
      mostPerDay: MOST_HOURS_A_DAY * HOUR,
    })),
    { kind: "notRead" },
  ],
  starts: NR_TRAINING_STARTS,
} satisfies Partial<LawGroup>;

export const brCipa: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("5.7.2, a"), source("5.7.4.4")],
      id: "workplace",
      words: {
        en: "Your workplace, how the work is done and the risks it brings",
        pt: "O local, as condições de trabalho e os riscos que ele traz",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, b")],
      id: "accidents",
      words: {
        en: "Accidents and illnesses from work, and how to prevent them",
        pt: "Acidentes e doenças do trabalho, e como prevenir",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, c")],
      id: "investigation",
      words: {
        en: "How to find out why an accident happened",
        pt: "Como descobrir por que um acidente aconteceu",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, d")],
      id: "hygiene",
      words: {
        en: "Basics of hygiene at work and of preventing risks",
        pt: "O básico de higiene do trabalho e de prevenção de riscos",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, e")],
      id: "laws",
      words: {
        en: "Labor and social security laws on safety and health",
        pt: "Leis trabalhistas e previdenciárias sobre segurança e saúde",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, f")],
      id: "inclusion",
      words: {
        en: "Including people with disabilities and people coming back after rehabilitation",
        pt: "Inclusão de pessoas com deficiência e de quem volta reabilitado",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, g")],
      id: "committee",
      words: { en: "How the CIPA works", pt: "Como a CIPA funciona" },
    },
    {
      by: "lesson",
      from: [source("5.7.2, h")],
      id: "harassment",
      words: {
        en: "Preventing harassment and other violence",
        pt: "Prevenção do assédio e de outras violências",
      },
    },
    {
      by: "company",
      from: [source("5.9.2")],
      id: "documents",
      todo: {
        en: "Keep the CIPA’s documents at hand",
        pt: "Guardar os documentos da CIPA no local",
      },
      words: {
        en: "The CIPA’s documents, kept at the workplace for the inspector",
        pt: "Os documentos da CIPA, guardados no local para a fiscalização",
      },
    },
    ...NR_TRAINING_ASKS,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [NR_TRAINING_TEST],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      ...shared,
      id: "members",
      reaches: [
        { is: { hasCipa: true } },
        { count: { min: 81, of: "inWorkplace" }, riskGrade: { max: 1 } },
        { count: { min: 51, of: "inWorkplace" }, riskGrade: { max: 2, min: 2 } },
        { count: { min: 20, of: "inWorkplace" }, riskGrade: { min: 3 } },
      ],
      who: { en: "CIPA members", pt: "Quem é da CIPA" },
    },
    {
      ...shared,
      id: "representative",
      reaches: [
        { is: { hasNr5Representative: true } },
        { count: { max: 80, of: "inWorkplace" }, riskGrade: { max: 1 } },
        { count: { max: 50, of: "inWorkplace" }, riskGrade: { max: 2, min: 2 } },
        { count: { max: 19, of: "inWorkplace" }, riskGrade: { min: 3 } },
      ],
      who: { en: "The NR-5 representative", pt: "O representante da NR-5" },
    },
  ],
  id: "br-cipa",
  languages: ["pt"],
  lessons: [
    { covers: ["committee"], title: { en: "What the CIPA does", pt: "O que a CIPA faz" } },
    {
      covers: ["workplace"],
      title: { en: "Look at your workplace", pt: "Olhar para o seu local de trabalho" },
    },
    {
      covers: ["accidents"],
      title: { en: "Accidents and illnesses from work", pt: "Acidentes e doenças do trabalho" },
    },
    {
      covers: ["hygiene"],
      title: { en: "Take the risk away first", pt: "Primeiro, eliminar o risco" },
    },
    { covers: ["investigation"], title: { en: "Why did it happen?", pt: "Por que aconteceu?" } },
    { covers: ["laws"], title: { en: "What the law guarantees", pt: "O que a lei garante" } },
    { covers: ["harassment"], title: { en: "Harassment and violence", pt: "Assédio e violência" } },
    {
      covers: ["inclusion"],
      title: { en: "Work that fits everybody", pt: "Um trabalho em que todo mundo cabe" },
    },
  ],
  name: { en: "CIPA, the safety committee", pt: "CIPA" },
  needs: [
    {
      id: "risks",
      words: { en: "The risks of this workplace", pt: "Os riscos deste local de trabalho" },
    },
    {
      id: "workplaces",
      words: {
        en: "The risk grade of each workplace, and how many people work there",
        pt: "O grau de risco de cada local e quantas pessoas trabalham nele",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("5.7.4.2 a 5.7.4.4"), general("1.7.9")],
      kind: "says",
      words: {
        en: "Yes, the whole of it, for CIPA members at risk grade 1 and for the NR-5 representative at any grade, as long as it covers the workplace’s own risks. Members at grade 2 need at least 4 hours in person, and at grades 3 and 4, 8 hours.",
        pt: "Sim, por inteiro, para quem é da CIPA em local de grau de risco 1 e para o representante da NR-5 em qualquer grau, desde que inclua os riscos do próprio local. Quem é da CIPA no grau 2 precisa de pelo menos 4 horas presenciais e, nos graus 3 e 4, de 8 horas.",
      },
    },
  ],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [
      ...NR_TRAINING_PROOF.keepFor.filter(({ kind }) => kind === "says"),
      {
        after: "training",
        from: [source("5.9.2")],
        kind: "says",
        words: { en: "Documents about the CIPA", pt: "Os documentos da CIPA" },
        years: 5,
      },
    ],
    keeps: NR_TRAINING_PROOF.keeps,
  },
  subject: "safetyCommittee",
  texts: [NR_5, NR_1],
  who: {
    from: [
      source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
      source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
    ],
    words: {
      en: "At risk grade 1, a workplace has a CIPA from 81 employees. One with too few people for a CIPA names a representative instead, unless a safety team already serves it. A supplier with 5 or more people at a client’s workplace names one too, and trains by the client’s risk grade. Construction sites have rules of their own.",
      pt: "No grau de risco 1, o local tem CIPA a partir de 81 pessoas empregadas. Onde não há gente suficiente para uma CIPA, a empresa nomeia um representante, a não ser que uma equipe de segurança do trabalho (SESMT) já atenda o local. Quem presta serviço com 5 ou mais pessoas no local de um cliente também nomeia, e treina pelo grau de risco do cliente. Canteiros de obras têm regras próprias.",
    },
  },
};
