import { type Requirement } from "../../requirement-contract";
import { CIPA_GROUPS } from "./cipa-groups";
import {
  NR_COST,
  NR_COST_TEXTS,
  NR_TECHNICAL_LEAD_FIRST,
  NR_TRAINING_ASKS,
  NR_TRAINING_NEEDS,
  NR_TRAINING_PROOF,
  NR_TRAINING_TEST,
} from "./nr-training";
import { NR_1, NR_5 } from "./texts/work-rules";

const source = (article: string) => ({ article, text: NR_5.id });
const general = (article: string) => ({ article, text: NR_1.id });

export const brCipa: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [source("5.7.2, a"), source("5.7.4.4")],
      id: "workplace",
      words: { en: "Your workplace and its risks", pt: "O local de trabalho e os riscos dele" },
    },
    {
      by: "lesson",
      from: [source("5.7.2, b")],
      id: "accidents",
      words: {
        en: "Preventing accidents and illnesses",
        pt: "Como prevenir acidentes e doenças do trabalho",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, c")],
      id: "investigation",
      words: { en: "Why an accident happened", pt: "Por que um acidente aconteceu" },
    },
    {
      by: "lesson",
      from: [source("5.7.2, d")],
      id: "hygiene",
      words: {
        en: "Hygiene and preventing risks",
        pt: "Higiene do trabalho e prevenção de riscos",
      },
    },
    {
      by: "lesson",
      from: [source("5.7.2, e")],
      id: "laws",
      words: { en: "Labor and social security laws", pt: "Leis trabalhistas e previdenciárias" },
    },
    {
      by: "lesson",
      from: [source("5.7.2, f")],
      id: "inclusion",
      words: {
        en: "Including people with disabilities or back from rehabilitation",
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
    ...NR_TRAINING_ASKS,
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [NR_TECHNICAL_LEAD_FIRST],
  check: [NR_TRAINING_TEST],
  cost: NR_COST,
  groups: CIPA_GROUPS,

  id: "br-cipa",
  languages: ["pt"],
  lessons: [
    {
      covers: ["committee"],
      picture: "meeting table",
      title: { en: "What the CIPA does", pt: "O que a CIPA faz" },
    },
    {
      covers: ["workplace"],
      picture: "magnifying glass",
      title: { en: "Look at your workplace", pt: "Olhar para o seu local de trabalho" },
    },
    {
      covers: ["accidents"],
      picture: "bandage",
      title: { en: "Accidents and illnesses from work", pt: "Acidentes e doenças do trabalho" },
    },
    {
      covers: ["hygiene"],
      picture: "wrench",
      title: { en: "Take the risk away first", pt: "Primeiro, eliminar o risco" },
    },
    {
      covers: ["investigation"],
      picture: "puzzle piece",
      title: { en: "Why did it happen?", pt: "Por que aconteceu?" },
    },
    {
      covers: ["laws"],
      picture: "law book",
      title: { en: "What the law guarantees", pt: "O que a lei garante" },
    },
    {
      covers: ["harassment"],
      picture: "hand",
      title: { en: "Harassment and violence", pt: "Assédio e violência" },
    },
    {
      covers: ["inclusion"],
      picture: "wheelchair symbol",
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
        en: "Each workplace’s risk grade and headcount",
        pt: "O grau de risco e o número de pessoas de cada local",
      },
    },
    ...NR_TRAINING_NEEDS,
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [source("5.7.4.2"), source("5.7.4.3 e 5.7.4.4"), general("1.7.9")],
      kind: "says",
      words: {
        en: "At grade 1, and for the representative, yes. CIPA members need 4 hours in person at grade 2, and 8 at grades 3 and 4.",
        pt: "No grau 1, e para o representante, sim. Quem é da CIPA precisa de 4 horas presenciais no grau 2, e de 8 nos graus 3 e 4.",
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
        words: {
          en: "The CIPA’s documents, at the workplace",
          pt: "Os documentos da CIPA, no local",
        },
        years: 5,
      },
    ],
    keeps: NR_TRAINING_PROOF.keeps,
  },
  subject: "safetyCommittee",
  texts: [NR_5, NR_1, ...NR_COST_TEXTS],
  who: {
    from: [
      source("5.4.1, 5.4.13, 5.7.1 e Quadro I"),
      source("5.4.1, Quadro I"),
      source("5.4.13 e 5.4.13.1"),
      source("5.7.4.2"),
      source("5.7.4.3 e 5.7.4.4"),
      source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I"),
      source("5.4.2, 5.8.1, 5.8.2 e Anexo I, 1.1"),
    ],
    leavesOut: [
      {
        from: [source("5.4.13 e 5.4.13.1")],
        quote:
          "5.4.13.1 No caso de atendimento pelo SESMT, este deverá desempenhar as atribuições da CIPA",
        words: {
          en: "Where a safety team (SESMT) looks after the workplace, nobody is named: it does the representative’s job.",
          pt: "Onde um SESMT atende o local, ninguém é nomeado: é ele que faz o papel do representante.",
        },
      },
      {
        from: [source("5.4.13.2, 5.7.4.5, 5.8.2 e 5.8.4 e Anexo I")],
        quote:
          "5.4.13.2 O microempreendedor individual - MEI está dispensado de nomear o representante da NR-05",
        words: {
          en: "An owner registered as MEI doesn’t name anybody.",
          pt: "MEI não precisa nomear ninguém.",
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
      en: "A workplace has a CIPA from 20 employees at risk grade 3 or 4, 51 at grade 2 and 81 at grade 1. A smaller one names a representative, unless it’s an MEI or has a safety team (SESMT). Companies working at clients’, building sites and seasonal businesses have rules of their own.",
      pt: "Um local tem CIPA a partir de 20 pessoas empregadas no grau de risco 3 ou 4, 51 no grau 2 e 81 no grau 1. Um menor nomeia um representante, a não ser que seja MEI ou tenha SESMT. Empresa que trabalha nos clientes, canteiro de obras e negócio de temporada têm regras próprias.",
    },
  },
};
