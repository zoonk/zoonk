import { type LawGroup, type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_PROOF,
  NR_TRAINING_STARTS,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_4, NR_5 } from "./texts/work-rules";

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
  from: [
    source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
    source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
  ],
  holds: [silent(NR_5, NR_1)],
  lasts: [
    ...HOURS_BY_RISK_GRADE.map(({ article, grade, hours }) => ({
      from: [source(article), source("5.7.4.1")],
      kind: "says" as const,
      minutes: hours * HOUR,
      mostPerDay: MOST_HOURS_A_DAY * HOUR,
      when: { en: `At risk grade ${grade}`, pt: `No grau de risco ${grade}` },
    })),
    { kind: "notRead" },
  ],
  starts: NR_TRAINING_STARTS,
} satisfies Partial<LawGroup>;

const BEFORE_THE_SEAT = {
  countedFrom: "newRole",
  from: [source("5.7.1")],
  kind: "says",
  limits: [{ days: 0 }],
} satisfies LawGroup["first"][number];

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
  cost: NR_COST,
  groups: [
    {
      ...shared,
      again: [
        {
          from: [source("5.4.6, 5.7.1 e 5.7.3")],
          kind: "says",
          months: REUSED_FOR_MONTHS,
          words: {
            en: "Before each new term, which lasts a year. A training less than 2 years old, from the same company, can be reused.",
            pt: "Antes de cada novo mandato, que dura um ano. Um treinamento feito há menos de 2 anos, na mesma empresa, pode ser aproveitado.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [source("5.7.1.1")],
          kind: "says",
          limits: [{ days: 30 }],
          when: { en: "A workplace’s first CIPA", pt: "Na primeira CIPA do local" },
          words: {
            en: "Counted from the day its members take their seats.",
            pt: "Contados a partir da posse.",
          },
        },
        BEFORE_THE_SEAT,
      ],
      id: "members",
      who: { en: "CIPA members", pt: "Quem é da CIPA" },
    },
    {
      ...shared,
      again: [
        {
          from: [source("5.4.14, 5.7.1 e 5.7.3")],
          kind: "says",
          months: REUSED_FOR_MONTHS,
          words: {
            en: "Somebody is named each year, and trained before starting. A training less than 2 years old, from the same company, can be reused.",
            pt: "A nomeação é feita todo ano, e o treinamento vem antes de começar. Um feito há menos de 2 anos, na mesma empresa, pode ser aproveitado.",
          },
        },
      ],
      first: [BEFORE_THE_SEAT],
      from: [source("5.4.13 e 5.4.13.1"), ...shared.from],
      id: "representative",
      who: {
        en: "The NR-5 representative, where there’s no CIPA",
        pt: "O representante da NR-5, onde não há CIPA",
      },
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
  name: { en: "NR-5: CIPA, the safety committee", pt: "NR-5: CIPA" },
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
      from: [source("5.7.4.3 e 5.7.4.4"), general("1.7.9")],
      kind: "says",
      words: {
        en: "Yes, the whole of it, at grade 1. It has to cover this workplace’s own risks.",
        pt: "Sim, por inteiro, no grau de risco 1. Precisa incluir os riscos do próprio local.",
      },
    },
    {
      from: [source("5.7.4.2"), source("5.7.4.3 e 5.7.4.4"), general("1.7.9")],
      kind: "says",
      words: {
        en: "For the NR-5 representative, yes, the whole of it. At grade 2, CIPA members need at least 4 hours in person, and at grades 3 and 4, 8 hours.",
        pt: "Para o representante da NR-5, sim, por inteiro. No grau de risco 2, quem é da CIPA precisa de pelo menos 4 horas presenciais e, nos graus 3 e 4, de 8 horas.",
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
  texts: [NR_5, NR_1, NR_4, ...NR_COST_TEXTS],
  who: {
    from: [
      source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
      source("5.4.1, Quadro I"),
      source("5.4.13 e 5.4.13.1"),
      source("5.8.1"),
      source("5.7.4.2"),
      source("5.7.4.3 e 5.7.4.4"),
      source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
    ],
    leavesOut: [
      {
        from: [source("5.4.13 e 5.4.13.1"), { article: "Quadro II", text: NR_4.id }],
        words: {
          en: "Where a safety team (SESMT) looks after the workplace, nobody is named: it does the representative’s job.",
          pt: "Onde um SESMT atende o local, ninguém é nomeado: é ele que faz o papel do representante.",
        },
      },
    ],
    line: [
      {
        words: {
          en: "A committee from 20, 51 or 81 people in a workplace, by its risk grade. One person below that",
          pt: "Uma comissão a partir de 20, 51 ou 81 pessoas no local, pelo grau de risco. Abaixo disso, uma pessoa",
        },
      },
    ],
    words: {
      en: "A workplace has a CIPA from 20 employees at risk grade 3 or 4, from 51 at grade 2 and from 81 at grade 1. One with fewer names a representative instead, unless a safety team (SESMT) already looks after it. An owner registered as MEI doesn’t have to name one, and people on the SESMT don’t take this training. A company that works at its clients’, such as a cleaning company, counts everybody in the state. Whoever sends 5 or more people to a client’s workplace names one there too, and trains by the client’s grade. Construction sites have rules of their own.",
      pt: "Um local tem CIPA a partir de 20 pessoas empregadas no grau de risco 3 ou 4, de 51 no grau 2 e de 81 no grau 1. Com menos gente, a empresa nomeia um representante, a não ser que um SESMT já atenda o local. MEI não precisa nomear, e quem é do SESMT não faz esse treinamento. Uma empresa que trabalha nos clientes, como uma de limpeza, conta todo mundo do estado. Quem presta serviço com 5 ou mais pessoas no local de um cliente também nomeia, e treina pelo grau de risco do cliente. Canteiros de obras têm regras próprias.",
    },
  },
};
